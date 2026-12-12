// Platzhalter ("Mitreisende ohne Konto"): the Orga lists everyone by name before they sign up,
// plans cars, rooms and duties with those names, then shares one trip link. Whoever joins via
// the link picks their name ("Wer bist du?") and takes over everything assigned to it.
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getMembership, requireMember, requireOrga, requireWritableMember } from "./lib/access";
import { createPlaceholder, getPlaceholder, mergePlaceholder, removePlaceholder } from "./lib/placeholders";
import { displayName, personOf, vPerson } from "./lib/people";
import { vCompanion, vDogLook } from "./schema";

/** Person view with the full name (first names alone can be ambiguous on the list). */
function fullPerson(u: Doc<"users">) {
  return { ...personOf(u), name: displayName(u) };
}

const MAX_NAMES = 50;

function normaliseName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new ConvexError("Bitte gib einen Namen ein.");
  if (n.length > 60) throw new ConvexError("Der Name ist zu lang.");
  return n;
}

/** Open Platzhalter of a trip (everyone on the list who has not picked their name yet). Kinder and Hunde are not. */
async function placeholdersOf(ctx: QueryCtx, tripId: Id<"trips">): Promise<Doc<"users">[]> {
  const ms = await ctx.db
    .query("memberships")
    .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
    .take(200);
  const out: Doc<"users">[] = [];
  for (const m of ms) {
    if (m.status === "abgesagt") continue;
    const u = await getPlaceholder(ctx, m.userId);
    if (u && !u.companion) out.push(u);
  }
  return out.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "de"));
}

/** A Platzhalter of this trip the caller may edit (any member, trip not archived). */
async function requireEditable(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  const access = await requireWritableMember(ctx, tripId);
  const user = await getPlaceholder(ctx, userId);
  if (!user || !(await getMembership(ctx, tripId, userId))) {
    throw new ConvexError("Diese Person hat sich schon angemeldet.");
  }
  return { ...access, user };
}

/** Any member: put one or more names on the trip (one Platzhalter each, or Kinder / Hunde). */
export const add = mutation({
  args: { tripId: v.id("trips"), names: v.array(v.string()), companion: v.optional(vCompanion) },
  returns: v.number(),
  handler: async (ctx, { tripId, names, companion }) => {
    await requireWritableMember(ctx, tripId);
    const clean = [...new Set(names.map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean))].map(normaliseName);
    if (clean.length === 0) throw new ConvexError("Bitte gib mindestens einen Namen ein.");
    if (clean.length > MAX_NAMES) throw new ConvexError(`Höchstens ${MAX_NAMES} Namen auf einmal.`);
    for (const name of clean) await createPlaceholder(ctx, tripId, name, companion);
    return clean.length;
  },
});

/** Any member: rename a Platzhalter. */
export const rename = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requireEditable(ctx, args.tripId, args.userId);
    await ctx.db.patch("users", user._id, { name: normaliseName(args.name) });
    return null;
  },
});

/** Any member: pick how a Hund on the list looks (its avatar). */
export const setDogLook = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users"), look: vDogLook },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requireEditable(ctx, args.tripId, args.userId);
    if (user.companion !== "hund") throw new ConvexError("Nur Hunde haben einen Hundekopf.");
    await ctx.db.patch("users", user._id, { dogLook: args.look });
    return null;
  },
});

/** Any member: take a Platzhalter off the trip (with its seat, bed, duties …). */
export const remove = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { tripId, userId }) => {
    await requireEditable(ctx, tripId, userId);
    await removePlaceholder(ctx, tripId, userId);
    return null;
  },
});

/** Rooms and cars a Platzhalter can be put into, with where it is now. null once it is taken. */
export const placement = query({
  args: { tripId: v.id("trips"), userId: v.id("users") },
  returns: v.union(
    v.null(),
    v.object({
      rooms: v.array(v.object({ id: v.id("rooms"), name: v.string(), free: v.number() })),
      roomId: v.union(v.id("rooms"), v.null()),
      cars: v.array(v.object({ id: v.id("cars"), name: v.string(), free: v.number() })),
      carId: v.union(v.id("cars"), v.null()),
      drives: v.boolean(),
    }),
  ),
  handler: async (ctx, { tripId, userId }) => {
    await requireMember(ctx, tripId);
    if (!(await getPlaceholder(ctx, userId)) || !(await getMembership(ctx, tripId, userId))) return null;
    const rooms = [];
    let roomId: Id<"rooms"> | null = null;
    for (const r of await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100)) {
      const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", r._id)).take(50);
      if (beds.some((b) => b.userId === userId)) roomId = r._id;
      rooms.push({ id: r._id, name: r.name, free: Math.max(0, r.capacity - beds.length) });
    }
    const cars = [];
    let carId: Id<"cars"> | null = null;
    let drives = false;
    for (const c of await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100)) {
      if (c.driverId === userId) drives = true;
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", c._id)).take(20);
      if (seats.some((s) => s.userId === userId)) carId = c._id;
      cars.push({ id: c._id, name: c.name, free: Math.max(0, c.seats - (c.driverId ? 1 : 0) - seats.length) });
    }
    return { rooms, roomId, cars, carId, drives };
  },
});

/** Any member: put a Platzhalter into a room (null = no bed). */
export const setRoom = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users"), roomId: v.union(v.id("rooms"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { tripId, userId, roomId }) => {
    await requireEditable(ctx, tripId, userId);
    const current = await ctx.db
      .query("roomBeds")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
      .take(10);
    if (roomId && current.some((b) => b.roomId === roomId)) return null;
    if (roomId) {
      const room = await ctx.db.get("rooms", roomId);
      if (!room || room.tripId !== tripId) throw new ConvexError("Zimmer nicht gefunden");
      const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).take(50);
      if (beds.length >= room.capacity) throw new ConvexError("Dieses Zimmer ist schon voll");
    }
    for (const b of current) await ctx.db.delete("roomBeds", b._id);
    if (roomId) await ctx.db.insert("roomBeds", { tripId, roomId, userId });
    return null;
  },
});

/** Any member: give a Platzhalter a seat in a car (null = no seat). */
export const setCar = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users"), carId: v.union(v.id("cars"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { tripId, userId, carId }) => {
    await requireEditable(ctx, tripId, userId);
    const current = await ctx.db
      .query("carSeats")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
      .take(10);
    if (carId && current.some((s) => s.carId === carId)) return null;
    if (carId) {
      const car = await ctx.db.get("cars", carId);
      if (!car || car.tripId !== tripId) throw new ConvexError("Auto nicht gefunden");
      const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100);
      if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Diese Person fährt selbst ein Auto.");
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
      if (seats.length >= car.seats - (car.driverId ? 1 : 0)) throw new ConvexError("Dieses Auto ist schon voll");
    }
    for (const s of current) await ctx.db.delete("carSeats", s._id);
    if (carId) {
      await ctx.db.insert("carSeats", { tripId, carId, userId });
      const m = await getMembership(ctx, tripId, userId);
      if (m?.takesTrain) await ctx.db.patch("memberships", m._id, { takesTrain: false });
    }
    return null;
  },
});

/** Members: the names on the list nobody has picked yet. */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.array(vPerson),
  handler: async (ctx, { tripId }) => {
    await requireMember(ctx, tripId);
    return (await placeholdersOf(ctx, tripId)).map(fullPerson);
  },
});

/**
 * "Wer bist du?": asked after joining via the link until the caller picks a name or joins
 * as Gast. `people` are the open names (may be empty: then only the Gast option is left).
 */
export const claimPrompt = query({
  args: { tripId: v.id("trips") },
  returns: v.union(v.null(), v.object({ tripName: v.string(), people: v.array(vPerson) })),
  handler: async (ctx, { tripId }) => {
    const { trip, membership } = await requireMember(ctx, tripId);
    if (!membership.claimPending) return null;
    return { tripName: trip.name, people: (await placeholdersOf(ctx, tripId)).map(fullPerson) };
  },
});

/** "Das bin ich": take over a Platzhalter (seat, bed, duties, name …) with the own account. */
export const claim = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { tripId, userId }) => {
    const { userId: me, membership } = await requireMember(ctx, tripId);
    if (!membership.claimPending) throw new ConvexError("Du hast deinen Namen schon gewählt.");
    const placeholder = await getPlaceholder(ctx, userId);
    if (!placeholder || placeholder.companion || !(await getMembership(ctx, tripId, userId))) {
      throw new ConvexError("Diesen Namen hat schon jemand gewählt. Such dir einen anderen aus.");
    }
    await mergePlaceholder(ctx, tripId, userId, me);
    const own = await getMembership(ctx, tripId, me);
    if (own) await ctx.db.patch("memberships", own._id, { claimPending: undefined });
    return null;
  },
});

/**
 * "Ich stehe nicht auf der Liste": join under an own name as Gast. Shows in die Herde but
 * does not count for the planning until the Orga makes them a Teilnehmer (makeParticipant).
 */
export const joinAsGuest = mutation({
  args: { tripId: v.id("trips"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { tripId, name }) => {
    const { userId, membership } = await requireMember(ctx, tripId);
    if (!membership.claimPending) throw new ConvexError("Du hast deinen Namen schon gewählt.");
    await ctx.db.patch("users", userId, { name: normaliseName(name) });
    await ctx.db.patch("memberships", membership._id, { claimPending: undefined, status: "gast" });
    return null;
  },
});

/** Orga: make a Gast a full Teilnehmer (counts for duties, Brötchen, seats …). */
export const makeParticipant = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { tripId, userId }) => {
    const { trip } = await requireOrga(ctx, tripId);
    if (trip.archived) throw new ConvexError("Frühere Reise. Listen sind nur lesbar.");
    const m = await getMembership(ctx, tripId, userId);
    if (!m || m.status !== "gast") throw new ConvexError("Diese Person ist kein Gast.");
    if (m.claimPending) throw new ConvexError("Diese Person hat ihren Namen noch nicht gewählt.");
    await ctx.db.patch("memberships", m._id, { status: "dabei" });
    return null;
  },
});
