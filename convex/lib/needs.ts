// "Braucht dich": open tasks of one person in one trip (Bett wählen, Mitbringliste, Brötchen).
// Shown on the Übersicht, at the top of Neuigkeiten and counted on the bell / app badge.
// Tasks are derived from the trip's data, so they disappear by themselves once done.
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { dayMeals } from "../roster";

export type Needs = {
  bed: boolean;
  /** Name of an item on the Mitbringliste nobody has claimed yet. */
  openGroupItem: string | null;
  /** ISO day of tomorrow's Frühstück when the person hasn't said how many Brötchen yet. */
  rollsFor: string | null;
};

export const NO_NEEDS: Needs = { bed: false, openGroupItem: null, rollsFor: null };

/** ISO day + n days (pure date arithmetic, no wall clock). */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Open tasks of `userId` in `trip` on `today` (the caller's ISO date). None for past or archived trips. */
export async function needsOf(ctx: QueryCtx, trip: Doc<"trips">, userId: Id<"users">, today: string): Promise<Needs> {
  if (trip.archived || trip.endDate < today) return NO_NEEDS;
  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", trip._id).eq("userId", userId))
    .unique();
  if (!membership || membership.status === "abgesagt") return NO_NEEDS;
  const mods = trip.modules;

  let bed = false;
  if (mods.stay) {
    const room = await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).first();
    const mine = await ctx.db
      .query("roomBeds")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", trip._id).eq("userId", userId))
      .first();
    bed = room !== null && mine === null;
  }

  let openGroupItem: string | null = null;
  if (mods.packing) {
    const items = await ctx.db.query("bringItems").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).take(500);
    const claims = await ctx.db.query("bringClaims").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).take(5000);
    const claimed = new Set(claims.map((c) => c.itemId));
    openGroupItem = items.find((i) => !claimed.has(i._id))?.name ?? null;
  }

  // Brötchen: asked the evening before (the day before the trip, too), only of people "dabei".
  let rollsFor: string | null = null;
  const tomorrow = addDays(today, 1);
  if (mods.roster && membership.status === "dabei" && trip.startDate <= tomorrow && tomorrow <= trip.endDate) {
    const breakfast = (await dayMeals(ctx, trip._id, tomorrow)).some((m) => m.slot === "fruehstueck" && m.planned);
    const answered = await ctx.db
      .query("rollOrders")
      .withIndex("by_tripId_and_date_and_userId", (q) => q.eq("tripId", trip._id).eq("date", tomorrow).eq("userId", userId))
      .unique();
    if (breakfast && !answered) rollsFor = tomorrow;
  }

  return { bed, openGroupItem, rollsFor };
}

/** How many tasks `needs` holds. */
export function needsCount(needs: Needs): number {
  return Number(needs.bed) + Number(needs.openGroupItem !== null) + Number(needs.rollsFor !== null);
}
