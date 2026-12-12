import { Resend } from "@convex-dev/resend";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { getMembership, requireOrga, requireUserId } from "./lib/access";
import { normaliseJoinCode } from "./admin";
import { MAIL_FROM, RESEND_API_KEY, SITE_URL } from "./lib/env";
import { mailDateRange, renderMail, type MailContent } from "./lib/mail";
import { displayName } from "./lib/people";

const resend = new Resend(components.resend, { testMode: false, apiKey: RESEND_API_KEY });

/**
 * Enqueue an email via the Resend component. Returns false when sending is not
 * possible (e.g. no API key in a dev deployment).
 */
async function sendMail(ctx: MutationCtx, to: string, subject: string, content: MailContent): Promise<boolean> {
  const { html, text } = renderMail(content);
  try {
    await resend.sendEmail(ctx, { from: MAIL_FROM, to, subject, text, html });
    return true;
  } catch (e) {
    console.error("E-Mail konnte nicht gesendet werden", e);
    return false;
  }
}

/** Public: trip name + dates for a join code, or null. Exposes nothing else. */
export const previewCode = query({
  args: { code: v.string() },
  returns: v.union(v.null(), v.object({ name: v.string(), startDate: v.string(), endDate: v.string() })),
  handler: async (ctx, { code }) => {
    const joinCode = normaliseJoinCode(code);
    if (!joinCode) return null;
    const trip = await ctx.db
      .query("trips")
      .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode))
      .first();
    if (!trip || trip.archived) return null;
    return { name: trip.name, startDate: trip.startDate, endDate: trip.endDate };
  },
});

/** Join a trip with its code: membership (Gast until "Wer bist du?" is answered) + active trip. Members stay as they are. */
export const joinByCode = mutation({
  args: { code: v.string() },
  returns: v.id("trips"),
  handler: async (ctx, { code }) => {
    const userId = await requireUserId(ctx);
    const joinCode = normaliseJoinCode(code);
    const trip = await ctx.db
      .query("trips")
      .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode))
      .first();
    if (!trip || trip.archived) throw new ConvexError("Diesen Reise-Link gibt es nicht.");
    const existing = await getMembership(ctx, trip._id, userId);
    if (!existing) {
      // New here: "Wer bist du?" (standIns.claimPrompt). Until they pick a name from the list
      // they are a Gast, which does not count for the planning.
      await ctx.db.insert("memberships", { tripId: trip._id, userId, role: "member", status: "gast", claimPending: true });
    }
    await ctx.db.patch("users", userId, { activeTripId: trip._id });
    return trip._id;
  },
});

/** Orga: nudge a member who is still "vielleicht" ("Erinnern"). */
export const remindMember = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users") },
  returns: v.object({ emailSent: v.boolean() }),
  handler: async (ctx, args) => {
    const { userId, trip } = await requireOrga(ctx, args.tripId);
    const m = await getMembership(ctx, trip._id, args.userId);
    if (!m) throw new ConvexError("Diese Person ist nicht Teil der Reise.");
    const [inviter, target] = [await ctx.db.get("users", userId), await ctx.db.get("users", args.userId)];
    if (!inviter || !target) throw new ConvexError("Person nicht gefunden");
    if (!target.email) return { emailSent: false };
    const from = displayName(inviter);
    const emailSent = await sendMail(ctx, target.email, `Bist du bei „${trip.name}“ dabei?`, {
      preheader: `${from} wartet auf deine Antwort.`,
      greeting: `Hallo ${displayName(target)},`,
      eyebrow: "Kurze Erinnerung",
      title: trip.name,
      meta: mailDateRange(trip.startDate, trip.endDate),
      intro: [
        `${from} möchte wissen, ob du bei „${trip.name}“ dabei bist.`,
        "Sag in herda kurz Bescheid, dann können alle besser planen.",
      ],
      // Signed out, "/" is the landing page; the sign-in page sends signed-in people on to the app.
      cta: { label: "Jetzt antworten", url: `${SITE_URL}/anmelden` },
      footer: `Du erhältst diese E-Mail, weil du auf herda zur Reise „${trip.name}“ gehörst und ${from} sie organisiert.`,
    });
    return { emailSent };
  },
});
