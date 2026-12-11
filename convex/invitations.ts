import { Resend } from "@convex-dev/resend";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMembership, requireMember, requireOrga, requireUserId, requireWritableMember } from "./lib/access";
import { normaliseJoinCode } from "./admin";
import { MAIL_FROM, RESEND_API_KEY, SITE_URL } from "./lib/env";
import { mailDateRange, renderMail, type MailContent } from "./lib/mail";
import { createPlaceholder, getPlaceholder, mergePlaceholder, removePlaceholder } from "./lib/placeholders";
import { colorFor, displayName, initialsOf, invitationName, peopleByIds, vPerson } from "./lib/people";
import { vColor } from "./schema";

const resend = new Resend(components.resend, { testMode: false, apiKey: RESEND_API_KEY });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normaliseName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new ConvexError("Bitte gib einen Namen ein.");
  if (n.length > 60) throw new ConvexError("Der Name ist zu lang.");
  return n;
}

/** A pending invitation the caller may edit: any member of a trip that is not archived. */
async function requireEditablePending(ctx: MutationCtx, invitationId: Id<"invitations">) {
  const inv = await ctx.db.get("invitations", invitationId);
  if (!inv) throw new ConvexError("Einladung nicht gefunden");
  await requireWritableMember(ctx, inv.tripId);
  if (inv.status !== "pending") throw new ConvexError("Die Einladung wurde schon angenommen.");
  return inv;
}

function joinUrl(trip: Doc<"trips">): string {
  return `${SITE_URL}/j/${trip.joinCode}`;
}

/**
 * Enqueue an email via the Resend component. Returns false when sending is not
 * possible (e.g. no API key in a dev deployment) so the invitation itself still sticks.
 */
async function sendMail(ctx: MutationCtx, to: string, subject: string, content: MailContent): Promise<boolean> {
  const { html, text } = renderMail(content);
  try {
    await resend.sendEmail(ctx, { from: MAIL_FROM, to, subject, text, html });
    return true;
  } catch (e) {
    console.error("Einladung konnte nicht gesendet werden", e);
    return false;
  }
}

async function sendInvitation(
  ctx: MutationCtx,
  inviter: Doc<"users">,
  trip: Doc<"trips">,
  to: string,
  name?: string,
): Promise<boolean> {
  const from = displayName(inviter);
  return await sendMail(ctx, to, `${from} lädt dich zu „${trip.name}“ ein`, {
    preheader: `Sag zu und plant die Reise gemeinsam auf herda.`,
    greeting: name ? `Hallo ${name},` : "Hallo,",
    eyebrow: "Du bist eingeladen",
    title: trip.name,
    meta: mailDateRange(trip.startDate, trip.endDate),
    intro: [
      `${from} hat dich zu „${trip.name}“ eingeladen und möchte die Reise gemeinsam mit dir planen.`,
      "Auf herda habt ihr Fahrten, Einkäufe, Zimmer und Küchendienst an einem Ort im Blick, statt alles im Gruppenchat zu suchen.",
    ],
    cta: { label: "Einladung annehmen", url: joinUrl(trip) },
    details: [
      `So geht’s: Öffne die Einladung und melde dich mit ${to} an. Du bekommst dann einen Anmeldelink per E-Mail, ein Passwort brauchst du nicht.`,
    ],
    footer: `Du erhältst diese E-Mail, weil ${from} dich auf herda eingeladen hat. Falls du nicht mitkommen möchtest, kannst du sie einfach ignorieren.`,
  });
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

/**
 * Any member: invite someone by name + email. Registered users are added right away;
 * everyone else becomes a full member through a stand-in user until they sign up.
 */
export const invite = mutation({
  args: { tripId: v.id("trips"), name: v.string(), email: v.string() },
  returns: v.object({
    result: v.union(v.literal("invited"), v.literal("added"), v.literal("alreadyMember")),
    emailSent: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const { userId, trip } = await requireWritableMember(ctx, args.tripId);
    const name = normaliseName(args.name);
    const email = normaliseEmail(args.email);
    if (!EMAIL.test(email) || email.length > 254) throw new ConvexError("Das ist keine gültige E-Mail-Adresse.");
    const inviter = await ctx.db.get("users", userId);
    if (!inviter) throw new ConvexError("Nicht angemeldet");

    const now = Date.now();
    const inv = await ctx.db
      .query("invitations")
      .withIndex("by_tripId_and_email", (q) => q.eq("tripId", trip._id).eq("email", email))
      .first();
    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    if (existingUser) {
      let result: "added" | "alreadyMember" = "alreadyMember";
      if (inv?.userId) await mergePlaceholder(ctx, trip._id, inv.userId, existingUser._id);
      if (!(await getMembership(ctx, trip._id, existingUser._id))) {
        await ctx.db.insert("memberships", { tripId: trip._id, userId: existingUser._id, role: "member", status: "dabei" });
        if (!existingUser.activeTripId) await ctx.db.patch("users", existingUser._id, { activeTripId: trip._id });
        result = "added";
      }
      if (inv) await ctx.db.patch("invitations", inv._id, { status: "accepted", userId: undefined, invitedBy: userId, lastSentAt: now });
      else await ctx.db.insert("invitations", { tripId: trip._id, email, name, invitedBy: userId, status: "accepted", lastSentAt: now });
      const emailSent = result === "added" ? await sendInvitation(ctx, inviter, trip, email, name) : false;
      return { result, emailSent };
    }

    if (inv && inv.status === "pending" && inv.userId && (await getPlaceholder(ctx, inv.userId))) {
      // Invited before: refresh the name and send the mail again.
      await ctx.db.patch("users", inv.userId, { name });
      await ctx.db.patch("invitations", inv._id, { name, invitedBy: userId, lastSentAt: now });
    } else {
      const placeholderId = await createPlaceholder(ctx, trip._id, name, email);
      const fields = { name, userId: placeholderId, status: "pending" as const, invitedBy: userId, lastSentAt: now };
      if (inv) await ctx.db.patch("invitations", inv._id, fields);
      else await ctx.db.insert("invitations", { tripId: trip._id, email, ...fields });
    }
    return { result: "invited" as const, emailSent: await sendInvitation(ctx, inviter, trip, email, name) };
  },
});

/** Any member: rename someone who has not joined yet. */
export const rename = mutation({
  args: { invitationId: v.id("invitations"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const inv = await requireEditablePending(ctx, args.invitationId);
    const name = normaliseName(args.name);
    await ctx.db.patch("invitations", inv._id, { name });
    if (inv.userId && (await getPlaceholder(ctx, inv.userId))) await ctx.db.patch("users", inv.userId, { name });
    return null;
  },
});

/** Any member: withdraw an invitation that has not been accepted yet (removes them from the trip). */
export const cancel = mutation({
  args: { invitationId: v.id("invitations") },
  returns: v.null(),
  handler: async (ctx, { invitationId }) => {
    const inv = await requireEditablePending(ctx, invitationId);
    if (inv.userId && (await getPlaceholder(ctx, inv.userId))) await removePlaceholder(ctx, inv.tripId, inv.userId);
    await ctx.db.delete("invitations", inv._id);
    return null;
  },
});

/** An open invitation with a stand-in the caller may place (any member, trip not archived). */
async function requireStandIn(ctx: MutationCtx | QueryCtx, invitationId: Id<"invitations">) {
  const inv = await ctx.db.get("invitations", invitationId);
  if (!inv) throw new ConvexError("Einladung nicht gefunden");
  await requireMember(ctx, inv.tripId);
  if (inv.status !== "pending" || !inv.userId) throw new ConvexError("Die Einladung wurde schon angenommen.");
  return { inv, userId: inv.userId };
}

/** Rooms and cars an invited person can be put into, with where they are now. */
export const placement = query({
  args: { invitationId: v.id("invitations") },
  // null once the invitation is gone (withdrawn or accepted).
  returns: v.union(v.null(), v.object({
    rooms: v.array(v.object({ id: v.id("rooms"), name: v.string(), free: v.number() })),
    roomId: v.union(v.id("rooms"), v.null()),
    cars: v.array(v.object({ id: v.id("cars"), name: v.string(), free: v.number() })),
    carId: v.union(v.id("cars"), v.null()),
    drives: v.boolean(),
  })),
  handler: async (ctx, { invitationId }) => {
    const found = await ctx.db.get("invitations", invitationId);
    if (!found || found.status !== "pending" || !found.userId) return null;
    const { inv, userId } = await requireStandIn(ctx, invitationId);
    const rooms = [];
    let roomId: Id<"rooms"> | null = null;
    for (const r of await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", inv.tripId)).take(100)) {
      const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", r._id)).take(50);
      if (beds.some((b) => b.userId === userId)) roomId = r._id;
      rooms.push({ id: r._id, name: r.name, free: Math.max(0, r.capacity - beds.length) });
    }
    const cars = [];
    let carId: Id<"cars"> | null = null;
    let drives = false;
    for (const c of await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", inv.tripId)).take(100)) {
      if (c.driverId === userId) drives = true;
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", c._id)).take(20);
      if (seats.some((s) => s.userId === userId)) carId = c._id;
      cars.push({ id: c._id, name: c.name, free: Math.max(0, c.seats - (c.driverId ? 1 : 0) - seats.length) });
    }
    return { rooms, roomId, cars, carId, drives };
  },
});

/** Any member: put an invited person into a room (null = no bed). */
export const setRoom = mutation({
  args: { invitationId: v.id("invitations"), roomId: v.union(v.id("rooms"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { invitationId, roomId }) => {
    const { inv, userId } = await requireStandIn(ctx, invitationId);
    await requireWritableMember(ctx, inv.tripId);
    const current = await ctx.db
      .query("roomBeds")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", inv.tripId).eq("userId", userId))
      .take(10);
    if (roomId && current.some((b) => b.roomId === roomId)) return null;
    if (roomId) {
      const room = await ctx.db.get("rooms", roomId);
      if (!room || room.tripId !== inv.tripId) throw new ConvexError("Zimmer nicht gefunden");
      const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).take(50);
      if (beds.length >= room.capacity) throw new ConvexError("Dieses Zimmer ist schon voll");
    }
    for (const b of current) await ctx.db.delete("roomBeds", b._id);
    if (roomId) await ctx.db.insert("roomBeds", { tripId: inv.tripId, roomId, userId });
    return null;
  },
});

/** Any member: give an invited person a seat in a car (null = no seat). */
export const setCar = mutation({
  args: { invitationId: v.id("invitations"), carId: v.union(v.id("cars"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { invitationId, carId }) => {
    const { inv, userId } = await requireStandIn(ctx, invitationId);
    await requireWritableMember(ctx, inv.tripId);
    const current = await ctx.db
      .query("carSeats")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", inv.tripId).eq("userId", userId))
      .take(10);
    if (carId && current.some((s) => s.carId === carId)) return null;
    if (carId) {
      const car = await ctx.db.get("cars", carId);
      if (!car || car.tripId !== inv.tripId) throw new ConvexError("Auto nicht gefunden");
      const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", inv.tripId)).take(100);
      if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Diese Person fährt selbst ein Auto.");
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
      if (seats.length >= car.seats - (car.driverId ? 1 : 0)) throw new ConvexError("Dieses Auto ist schon voll");
    }
    for (const s of current) await ctx.db.delete("carSeats", s._id);
    if (carId) {
      await ctx.db.insert("carSeats", { tripId: inv.tripId, carId, userId });
      const m = await getMembership(ctx, inv.tripId, userId);
      if (m?.takesTrain) await ctx.db.patch("memberships", m._id, { takesTrain: false });
    }
    return null;
  },
});

/** One-off: give open invitations from before stand-ins existed their stand-in member. */
export const backfillPlaceholders = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    let created = 0;
    for await (const inv of ctx.db.query("invitations")) {
      if (inv.status !== "pending" || inv.userId) continue;
      const userId = await createPlaceholder(ctx, inv.tripId, invitationName(inv), inv.email);
      await ctx.db.patch("invitations", inv._id, { userId, name: invitationName(inv) });
      created++;
    }
    return created;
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
    return { emailSent: await sendInvitation(ctx, inviter, trip, inv.email, inv.name) };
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
      cta: { label: "Jetzt antworten", url: SITE_URL },
      footer: `Du erhältst diese E-Mail, weil du auf herda zur Reise „${trip.name}“ gehörst und ${from} sie organisiert.`,
    });
    return { emailSent };
  },
});

/** Orga: open invitations + members who are still "vielleicht" (Admin → Einladungen). */
export const listForTrip = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    pending: v.array(
      v.object({
        id: v.id("invitations"),
        name: v.string(),
        email: v.string(),
        initials: v.string(),
        color: vColor,
        lastSentAt: v.number(),
      }),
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
        name: invitationName(i),
        email: i.email,
        initials: initialsOf(invitationName(i)),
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
