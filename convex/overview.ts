import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireMember } from "./lib/access";
import { peopleByIds, vPerson, type Person } from "./lib/people";
import { vDutyKind } from "./schema";

/** ISO day + n days (pure date arithmetic, no wall clock). */
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

const DUTY_ORDER = { Kochen: 0, Abwasch: 1, Aufräumen: 2 } as const;

/**
 * Everything "Reise · Übersicht" needs for one trip in one query.
 * `today` is the client's ISO date (queries must not read the clock).
 */
export const get = query({
  args: { tripId: v.id("trips"), today: v.string() },
  returns: v.object({
    members: v.object({ dabei: v.number(), vielleicht: v.number(), preview: v.array(vPerson) }),
    needs: v.object({
      bed: v.boolean(),
      unclaimedGroceries: v.number(),
      openGroupItem: v.union(v.string(), v.null()),
    }),
    rides: v.object({
      cars: v.array(v.object({ id: v.id("cars"), name: v.string(), seats: v.array(v.union(vPerson, v.null())) })),
      needSeat: v.array(vPerson),
    }),
    groceries: v.object({ done: v.number(), total: v.number() }),
    packing: v.object({ done: v.number(), total: v.number() }),
    roster: v.object({
      days: v.array(v.object({ date: v.string(), dinner: v.union(v.string(), v.null()), cooks: v.array(vPerson) })),
      myShifts: v.array(v.object({ date: v.string(), kind: vDutyKind })),
    }),
    today: v.union(
      v.null(),
      v.object({
        date: v.string(),
        breakfast: v.union(v.string(), v.null()),
        lunch: v.union(v.string(), v.null()),
        dinner: v.union(v.string(), v.null()),
        // null when the user doesn't cook today; otherwise the other cooks.
        cookingWith: v.union(v.null(), v.array(vPerson)),
      }),
    ),
    stay: v.object({ name: v.union(v.string(), v.null()), rooms: v.number(), checkIn: v.union(v.string(), v.null()) }),
  }),
  handler: async (ctx, { tripId, today }) => {
    const { userId, trip } = await requireMember(ctx, tripId);
    const mods = trip.modules;

    // ---- Herde ----
    const memberships = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(200);
    const dabei = memberships.filter((m) => m.status === "dabei");
    const people = await peopleByIds(ctx, memberships.map((m) => m.userId));
    const personList = (ids: Id<"users">[]): Person[] => ids.map((id) => people.get(id)).filter((p): p is Person => !!p);

    // ---- Wer fährt ----
    const cars: Array<{ id: Id<"cars">; name: string; seats: Array<Person | null> }> = [];
    const needSeat: Person[] = [];
    if (mods.rides) {
      const placed = new Set<Id<"users">>();
      const carDocs = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(50);
      for (const car of carDocs) {
        const seatDocs = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", car._id)).take(20);
        const ids = [car.driverId, ...seatDocs.map((s) => s.userId)];
        ids.forEach((id) => placed.add(id));
        const extra = await peopleByIds(ctx, ids.filter((id) => !people.has(id)));
        const seated = ids.map((id) => people.get(id) ?? extra.get(id) ?? null).filter((p): p is Person => !!p);
        const seats: Array<Person | null> = [...seated];
        while (seats.length < car.seats) seats.push(null);
        cars.push({ id: car._id, name: car.name, seats });
      }
      for (const m of dabei) {
        if (!placed.has(m.userId) && !m.takesTrain) needSeat.push(...personList([m.userId]));
      }
    }

    // ---- Einkauf ----
    let groDone = 0;
    let groTotal = 0;
    let unclaimedGroceries = 0;
    if (mods.groceries) {
      const items = await ctx.db.query("groceryItems").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
      groTotal = items.length;
      groDone = items.filter((i) => i.done).length;
      unclaimedGroceries = items.filter((i) => !i.claimedBy && !i.done).length;
    }

    // ---- Packliste ----
    let packDone = 0;
    let packTotal = 0;
    let openGroupItem: string | null = null;
    if (mods.packing) {
      const mine = await ctx.db
        .query("packingItems")
        .withIndex("by_tripId_and_ownerId", (q) => q.eq("tripId", tripId).eq("ownerId", userId))
        .take(300);
      const personal = mine.filter((i) => i.kind === "personal");
      packTotal = personal.length;
      packDone = personal.filter((i) => i.done).length;
      const group = await ctx.db
        .query("packingItems")
        .withIndex("by_tripId_and_kind", (q) => q.eq("tripId", tripId).eq("kind", "group"))
        .take(300);
      openGroupItem = group.find((i) => !i.claimedBy)?.name ?? null;
    }

    // ---- Küchendienst ----
    const during = trip.startDate <= today && today <= trip.endDate;
    const from = during ? today : trip.startDate;
    const days: Array<{ date: string; dinner: string | null; cooks: Person[] }> = [];
    const myShifts: Array<{ date: string; kind: "Kochen" | "Abwasch" | "Aufräumen" }> = [];
    let todayInfo: null | {
      date: string;
      breakfast: string | null;
      lunch: string | null;
      dinner: string | null;
      cookingWith: Person[] | null;
    } = null;
    if (mods.roster) {
      for (let i = 0; i < 3; i++) {
        const date = addDays(from, i);
        if (date > trip.endDate) break;
        const meal = await ctx.db
          .query("meals")
          .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
          .first();
        const duties = await ctx.db
          .query("duties")
          .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
          .take(50);
        const cookIds = duties.filter((d) => d.kind === "Kochen").map((d) => d.userId);
        const extra = await peopleByIds(ctx, cookIds.filter((id) => !people.has(id)));
        const cooks = cookIds.map((id) => people.get(id) ?? extra.get(id)).filter((p): p is Person => !!p);
        days.push({ date, dinner: meal?.dinner ?? null, cooks });
        if (during && i === 0) {
          todayInfo = {
            date,
            breakfast: meal?.breakfast ?? null,
            lunch: meal?.lunch ?? null,
            dinner: meal?.dinner ?? null,
            cookingWith: cookIds.includes(userId) ? cooks.filter((p) => p.id !== userId) : null,
          };
        }
      }
      const mine = await ctx.db
        .query("duties")
        .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
        .take(100);
      mine
        .filter((d) => d.date >= from)
        .sort((a, b) => a.date.localeCompare(b.date) || DUTY_ORDER[a.kind] - DUTY_ORDER[b.kind])
        .forEach((d) => myShifts.push({ date: d.date, kind: d.kind }));
    }

    // ---- Unterkunft ----
    let roomCount = 0;
    let hasBed = false;
    if (mods.stay) {
      const rooms = await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100);
      roomCount = rooms.length;
      const bed = await ctx.db
        .query("roomBeds")
        .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
        .first();
      hasBed = bed !== null;
    }

    return {
      members: {
        dabei: dabei.length,
        vielleicht: memberships.filter((m) => m.status === "vielleicht").length,
        preview: personList(dabei.map((m) => m.userId)).slice(0, 4),
      },
      needs: {
        bed: mods.stay && roomCount > 0 && !hasBed,
        unclaimedGroceries,
        openGroupItem,
      },
      rides: { cars, needSeat },
      groceries: { done: groDone, total: groTotal },
      packing: { done: packDone, total: packTotal },
      roster: { days, myShifts },
      today: todayInfo,
      stay: { name: trip.stay?.name ?? null, rooms: roomCount, checkIn: trip.stay?.checkIn ?? null },
    };
  },
});
