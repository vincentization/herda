// Platzhalter: names the Orga puts on a trip before those people have an account.
// They are real `users` (pending) + `memberships`, so every module (rides, stay, roster,
// bring …) treats them like anyone else. Whoever joins via the trip link picks their name
// ("Wer bist du?", standIns.claim) and everything that points at the Platzhalter moves to
// their account.
import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { colorFor } from "./people";

/** Create the Platzhalter user (or a Kind / Hund) and its membership (member, dabei). */
export async function createPlaceholder(ctx: MutationCtx, tripId: Id<"trips">, name: string, companion?: "kind" | "hund"): Promise<Id<"users">> {
  const userId = await ctx.db.insert("users", { name, pending: true, companion, color: colorFor(name.toLowerCase()) });
  await ctx.db.insert("memberships", { tripId, userId, role: "member", status: "dabei" });
  return userId;
}

/** A Kind or Hund on the list (never claimed, no Küchendienst, can't drive). */
export async function isCompanion(ctx: QueryCtx | MutationCtx, userId: Id<"users">): Promise<boolean> {
  return !!(await ctx.db.get("users", userId))?.companion;
}

/** A stand-in user, or null when `userId` is a registered account. */
export async function getPlaceholder(ctx: QueryCtx | MutationCtx, userId: Id<"users">): Promise<Doc<"users"> | null> {
  const user = await ctx.db.get("users", userId);
  return user?.pending ? user : null;
}

/**
 * Remove someone from a trip with everything assigned to them (seat, bed, duties, bring list,
 * Brötchen); a stand-in is deleted as well. Refused while they drive a car, so nobody's seat
 * disappears silently, unless `dropDriver`: then the car stays, with "Fahrer gesucht".
 */
export async function removePlaceholder(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">, opts: { dropDriver?: boolean } = {}) {
  const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100);
  const user = await ctx.db.get("users", userId);
  for (const car of cars.filter((c) => c.driverId === userId)) {
    if (!opts.dropDriver) throw new ConvexError(`${user?.name ?? "Diese Person"} fährt ein Auto. Gib es zuerst jemand anderem oder lösch es.`);
    await ctx.db.patch("cars", car._id, { driverId: undefined });
  }
  for (const s of await byTripAndUser(ctx, "carSeats", tripId, userId)) await ctx.db.delete("carSeats", s._id);
  for (const b of await byTripAndUser(ctx, "roomBeds", tripId, userId)) await ctx.db.delete("roomBeds", b._id);
  for (const d of await byTripAndUser(ctx, "mealShifts", tripId, userId)) await ctx.db.delete("mealShifts", d._id);
  for (const c of await bringClaimsOf(ctx, tripId, userId)) await ctx.db.delete("bringClaims", c._id);
  for (const r of await rollOrdersOf(ctx, tripId, userId)) await ctx.db.delete("rollOrders", r._id);
  const m = await membershipOf(ctx, tripId, userId);
  if (m) await ctx.db.delete("memberships", m._id);
  if (user?.pending) {
    // Beerpong results stay, as a plain name without an account.
    for (const p of await ctx.db.query("beerpongPlayers").withIndex("by_userId", (q) => q.eq("userId", userId)).take(10)) {
      await ctx.db.patch("beerpongPlayers", p._id, { userId: undefined });
    }
    await ctx.db.delete("users", userId);
  } else if (user?.activeTripId === tripId) {
    // A registered account keeps existing; it just no longer opens on this trip.
    await ctx.db.patch("users", userId, { activeTripId: undefined });
  }
}

/**
 * Move a stand-in's place in a trip (membership, car, seat, bed, duties, bring list)
 * to the real account `realId`, then delete the stand-in. The membership is the planned one;
 * for seats, beds, duties … the account's own entry wins where it already has one.
 */
export async function mergePlaceholder(ctx: MutationCtx, tripId: Id<"trips">, placeholderId: Id<"users">, realId: Id<"users">) {
  const placeholder = await getPlaceholder(ctx, placeholderId);
  if (!placeholder || placeholderId === realId) return;

  const m = await membershipOf(ctx, tripId, placeholderId);
  const own = await membershipOf(ctx, tripId, realId);
  // The planned membership (status, Anreise) wins; the account keeps an Orga role it already has.
  if (m && own) {
    await ctx.db.patch("memberships", m._id, { userId: realId, role: own.role === "orga" ? "orga" : m.role });
    await ctx.db.delete("memberships", own._id);
  } else if (m) await ctx.db.patch("memberships", m._id, { userId: realId });

  const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100);
  const realDrives = cars.some((c) => c.driverId === realId);
  for (const car of cars) {
    if (car.driverId === placeholderId) await ctx.db.patch("cars", car._id, { driverId: realId });
  }
  const drives = realDrives || cars.some((c) => c.driverId === placeholderId);

  const ownSeats = await byTripAndUser(ctx, "carSeats", tripId, realId);
  for (const s of await byTripAndUser(ctx, "carSeats", tripId, placeholderId)) {
    if (drives || ownSeats.length > 0) await ctx.db.delete("carSeats", s._id);
    else await ctx.db.patch("carSeats", s._id, { userId: realId });
  }
  if (drives) for (const s of ownSeats) await ctx.db.delete("carSeats", s._id);

  const ownBeds = await byTripAndUser(ctx, "roomBeds", tripId, realId);
  for (const b of await byTripAndUser(ctx, "roomBeds", tripId, placeholderId)) {
    if (ownBeds.length > 0) await ctx.db.delete("roomBeds", b._id);
    else await ctx.db.patch("roomBeds", b._id, { userId: realId });
  }

  // Küchendienst: one sign-up per meal; the account's own one wins.
  const ownMeals = new Set((await byTripAndUser(ctx, "mealShifts", tripId, realId)).map((d) => d.mealId));
  for (const d of await byTripAndUser(ctx, "mealShifts", tripId, placeholderId)) {
    if (ownMeals.has(d.mealId)) await ctx.db.delete("mealShifts", d._id);
    else await ctx.db.patch("mealShifts", d._id, { userId: realId });
  }

  const ownClaims = new Set((await bringClaimsOf(ctx, tripId, realId)).map((c) => c.itemId));
  for (const c of await bringClaimsOf(ctx, tripId, placeholderId)) {
    if (ownClaims.has(c.itemId)) await ctx.db.delete("bringClaims", c._id);
    else await ctx.db.patch("bringClaims", c._id, { userId: realId });
  }

  // Brötchen: one order per day; the account's own one wins.
  const ownDays = new Set((await rollOrdersOf(ctx, tripId, realId)).map((r) => r.date));
  for (const r of await rollOrdersOf(ctx, tripId, placeholderId)) {
    if (ownDays.has(r.date)) await ctx.db.delete("rollOrders", r._id);
    else await ctx.db.patch("rollOrders", r._id, { userId: realId });
  }

  // Beerpong: the Platzhalter's player becomes the account's. If the account already has
  // a player of its own, that one stays linked and the other keeps its results as a name.
  const ownPlayer = await ctx.db.query("beerpongPlayers").withIndex("by_userId", (q) => q.eq("userId", realId)).first();
  for (const p of await ctx.db.query("beerpongPlayers").withIndex("by_userId", (q) => q.eq("userId", placeholderId)).take(10)) {
    await ctx.db.patch("beerpongPlayers", p._id, { userId: ownPlayer ? undefined : realId });
  }

  // Keep the avatar colour the group already knows, and the name if the account has none yet.
  const real = await ctx.db.get("users", realId);
  if (real && !real.name?.trim() && placeholder.name) await ctx.db.patch("users", realId, { name: placeholder.name });
  if (placeholder.color) await ctx.db.patch("users", realId, { color: placeholder.color });
  await ctx.db.delete("users", placeholderId);
}

async function membershipOf(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  return await ctx.db
    .query("memberships")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
    .unique();
}

function byTripAndUser(ctx: MutationCtx, table: "carSeats", tripId: Id<"trips">, userId: Id<"users">): Promise<Doc<"carSeats">[]>;
function byTripAndUser(ctx: MutationCtx, table: "roomBeds", tripId: Id<"trips">, userId: Id<"users">): Promise<Doc<"roomBeds">[]>;
function byTripAndUser(ctx: MutationCtx, table: "mealShifts", tripId: Id<"trips">, userId: Id<"users">): Promise<Doc<"mealShifts">[]>;
async function byTripAndUser(ctx: MutationCtx, table: "carSeats" | "roomBeds" | "mealShifts", tripId: Id<"trips">, userId: Id<"users">) {
  switch (table) {
    case "carSeats":
      return await ctx.db.query("carSeats").withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId)).take(200);
    case "roomBeds":
      return await ctx.db.query("roomBeds").withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId)).take(200);
    case "mealShifts":
      return await ctx.db.query("mealShifts").withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId)).take(200);
  }
}

async function rollOrdersOf(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  return await ctx.db.query("rollOrders").withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId)).take(200);
}

async function bringClaimsOf(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  const claims = await ctx.db.query("bringClaims").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(2000);
  return claims.filter((c) => c.userId === userId);
}
