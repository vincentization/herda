import { Resend } from "@convex-dev/resend";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { getMembership, requireOrga, requireUserId } from "./lib/access";
import { normaliseJoinCode } from "./admin";
import { MAIL_FROM, RESEND_API_KEY, SITE_URL } from "./lib/env";
import { colorFor, displayName, initialsOf, peopleByIds, vPerson } from "./lib/people";
import { vColor } from "./schema";

const resend = new Resend(components.resend, { testMode: false, apiKey: RESEND_API_KEY });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function joinUrl(trip: Doc<"trips">): string {
  return `${SITE_URL}/j/${trip.joinCode}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Enqueue an email via the Resend component. Returns false when sending is not
 * possible (e.g. no API key in a dev deployment) so the invitation itself still sticks.
 */
async function sendMail(ctx: MutationCtx, to: string, subject: string, lines: string[], link: string): Promise<boolean> {
  const text = [...lines, "", link].join("\n");
  const html =
    lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("") +
    `<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`;
  try {
    await resend.sendEmail(ctx, { from: MAIL_FROM, to, subject, text, html });
    return true;
  } catch (e) {
    console.error("Einladung konnte nicht gesendet werden", e);
    return false;
  }
}

async function sendInvitation(ctx: MutationCtx, inviter: Doc<"users">, trip: Doc<"trips">, to: string): Promise<boolean> {
  const from = displayName(inviter);
  return await sendMail(
    ctx,
    to,
    `${from} lädt dich zu „${trip.name}“ ein`,
    [
      "Hallo!",
      `${from} lädt dich zu „${trip.name}“ ein. Auf herda plant ihr Fahrten, Einkauf, Zimmer und Küchendienst zusammen.`,
      `Öffne den Link und melde dich mit dieser E-Mail-Adresse an (${to}). Du bekommst dann einen Anmeldelink, ganz ohne Passwort.`,
    ],
    joinUrl(trip),
  );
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

/** Join a trip with its code: membership (member / dabei) + active trip. */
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
    if (!trip || trip.archived) throw new ConvexError("Diesen Einladungscode gibt es nicht.");
    const existing = await getMembership(ctx, trip._id, userId);
    if (!existing) {
      await ctx.db.insert("memberships", { tripId: trip._id, userId, role: "member", status: "dabei" });
    }
    await ctx.db.patch("users", userId, { activeTripId: trip._id });
    return trip._id;
  },
});

/** Orga: invite someone by email. Existing users are added right away. */
export const invite = mutation({
  args: { tripId: v.id("trips"), email: v.string() },
  returns: v.object({
    result: v.union(v.literal("invited"), v.literal("added"), v.literal("alreadyMember")),
    emailSent: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const { userId, trip } = await requireOrga(ctx, args.tripId);
    if (trip.archived) throw new ConvexError("Frühere Reise. Stelle sie zuerst wieder her.");
    const email = normaliseEmail(args.email);
    if (!EMAIL.test(email) || email.length > 254) throw new ConvexError("Das ist keine gültige E-Mail-Adresse.");
    const inviter = await ctx.db.get("users", userId);
    if (!inviter) throw new ConvexError("Nicht angemeldet");

    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    let result: "invited" | "added" | "alreadyMember" = "invited";
    if (existingUser) {
      const m = await getMembership(ctx, trip._id, existingUser._id);
      if (m) {
        result = "alreadyMember";
      } else {
        await ctx.db.insert("memberships", { tripId: trip._id, userId: existingUser._id, role: "member", status: "dabei" });
        if (!existingUser.activeTripId) await ctx.db.patch("users", existingUser._id, { activeTripId: trip._id });
        result = "added";
      }
    }

    const now = Date.now();
    const inv = await ctx.db
      .query("invitations")
      .withIndex("by_tripId_and_email", (q) => q.eq("tripId", trip._id).eq("email", email))
      .first();
    const status = existingUser ? "accepted" : "pending";
    if (inv) {
      await ctx.db.patch("invitations", inv._id, { status, invitedBy: userId, lastSentAt: now });
    } else {
      await ctx.db.insert("invitations", { tripId: trip._id, email, invitedBy: userId, status, lastSentAt: now });
    }
    const emailSent = result === "alreadyMember" ? false : await sendInvitation(ctx, inviter, trip, email);
    return { result, emailSent };
  },
});

/** Orga: resend a pending invitation ("Erinnern"). */
export const remind = mutation({
  args: { invitationId: v.id("invitations") },
  returns: v.object({ emailSent: v.boolean() }),
  handler: async (ctx, { invitationId }) => {
    const inv = await ctx.db.get("invitations", invitationId);
    if (!inv) throw new ConvexError("Einladung nicht gefunden");
    const { userId, trip } = await requireOrga(ctx, inv.tripId);
    if (inv.status !== "pending") throw new ConvexError("Die Einladung wurde schon angenommen.");
    const inviter = await ctx.db.get("users", userId);
    if (!inviter) throw new ConvexError("Nicht angemeldet");
    await ctx.db.patch("invitations", inv._id, { lastSentAt: Date.now() });
    return { emailSent: await sendInvitation(ctx, inviter, trip, inv.email) };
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
    const emailSent = await sendMail(
      ctx,
      target.email,
      `Bist du bei „${trip.name}“ dabei?`,
      [`Hallo ${displayName(target)}!`, `${from} fragt, ob du bei „${trip.name}“ dabei bist. Sag in herda kurz Bescheid.`],
      SITE_URL,
    );
    return { emailSent };
  },
});

/** Orga: open invitations + members who are still "vielleicht" (Admin → Einladungen). */
export const listForTrip = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    pending: v.array(
      v.object({ id: v.id("invitations"), email: v.string(), initials: v.string(), color: vColor, lastSentAt: v.number() }),
    ),
    maybe: v.array(vPerson),
  }),
  handler: async (ctx, { tripId }) => {
    await requireOrga(ctx, tripId);
    const invs = await ctx.db
      .query("invitations")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(200);
    const pending = invs
      .filter((i) => i.status === "pending")
      .map((i) => ({
        id: i._id,
        email: i.email,
        initials: initialsOf(i.email.split("@")[0].replace(/[._-]+/g, " ")),
        color: colorFor(i.email),
        lastSentAt: i.lastSentAt,
      }));
    const ms = await ctx.db
      .query("memberships")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(200);
    const maybeIds: Id<"users">[] = ms.filter((m) => m.status === "vielleicht").map((m) => m.userId);
    const people = await peopleByIds(ctx, maybeIds);
    const maybe = maybeIds.flatMap((id) => {
      const p = people.get(id);
      return p ? [p] : [];
    });
    return { pending, maybe };
  },
});
