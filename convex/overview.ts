import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireMember } from "./lib/access";
import { peopleByIds, vPerson, type Person } from "./lib/people";
import { dayMeals, shiftsOf } from "./roster";
import { vMealSlot, vShiftRole } from "./schema";

/** ISO day + n days (pure date arithmetic, no wall clock). */
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

const PHOTO_COUNT_CAP = 500;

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
      openGroupItem: v.union(v.string(), v.null()),
      // ISO day of tomorrow's Frühstück when the user hasn't said how many Brötchen yet.
      rollsFor: v.union(v.string(), v.null()),
    }),
    rides: v.object({
      cars: v.array(v.object({ id: v.id("cars"), name: v.string(), seats: v.array(v.union(vPerson, v.null())) })),
      needSeat: v.array(vPerson),
    }),
    groceries: v.object({ done: v.number(), total: v.number() }),
    packing: v.object({ done: v.number(), total: v.number() }),
    roster: v.object({
      days: v.array(v.object({ date: v.string(), dinner: v.union(v.string(), v.null()), cooks: v.array(vPerson) })),
      myShifts: v.array(v.object({ date: v.string(), slot: vMealSlot, label: v.string(), role: vShiftRole })),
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
    gallery: v.object({ total: v.number(), capped: v.boolean(), preview: v.array(v.string()) }),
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
        const ids = [...(car.driverId ? [car.driverId] : []), ...seatDocs.map((s) => s.userId)];
        ids.forEach((id) => placed.add(id));
        const extra = await peopleByIds(ctx, ids.filter((id) => !people.has(id)));
        const seated = ids.map((id) => people.get(id) ?? extra.get(id) ?? null).filter((p): p is Person => !!p);
        // First circle is the driver's seat; empty when nobody drives yet.
        const seats: Array<Person | null> = car.driverId ? [...seated] : [null, ...seated];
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
    if (mods.groceries) {
      const items = await ctx.db.query("groceryItems").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
      groTotal = items.length;
      groDone = items.filter((i) => i.done).length;
    }

    // ---- Wer bringt was mit ----
    let packDone = 0;
    let packTotal = 0;
    let openGroupItem: string | null = null;
    if (mods.packing) {
      const items = await ctx.db.query("bringItems").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
      const claims = await ctx.db.query("bringClaims").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(5000);
      const claimed = new Set(claims.map((c) => c.itemId));
      packTotal = items.length;
      packDone = items.filter((i) => claimed.has(i._id)).length;
      openGroupItem = items.find((i) => !claimed.has(i._id))?.name ?? null;
    }

    // ---- Küchendienst ----
    const during = trip.startDate <= today && today <= trip.endDate;
    const from = during ? today : trip.startDate;
    const days: Array<{ date: string; dinner: string | null; cooks: Person[] }> = [];
    let myShifts: Array<{ date: string; slot: "fruehstueck" | "mittag" | "abend"; label: string; role: "koch" | "dienst" }> = [];
    let todayInfo: null | {
      date: string;
      breakfast: string | null;
      lunch: string | null;
      dinner: string | null;
      cookingWith: Person[] | null;
    } = null;
    let rollsFor: string | null = null;
    if (mods.roster) {
      for (let i = 0; i < 3; i++) {
        const date = addDays(from, i);
        if (date > trip.endDate) break;
        const meals = await dayMeals(ctx, tripId, date);
        const allCooks = meals.flatMap((m) => m.cookIds);
        const extra = await peopleByIds(ctx, allCooks.filter((id) => !people.has(id)));
        const personOfId = (id: Id<"users">) => people.get(id) ?? extra.get(id);
        const dinner = meals.find((m) => m.slot === "abend");
        const cooks = (dinner?.cookIds ?? []).map(personOfId).filter((p): p is Person => !!p);
        days.push({ date, dinner: dinner?.title ?? null, cooks });
        if (during && i === 0) {
          const title = (slot: string) => meals.find((m) => m.slot === slot)?.title ?? null;
          const mine = meals.filter((m) => m.cookIds.includes(userId));
          const others = [...new Set(mine.flatMap((m) => m.cookIds))].filter((id) => id !== userId);
          todayInfo = {
            date,
            breakfast: title("fruehstueck"),
            lunch: title("mittag"),
            dinner: title("abend"),
            cookingWith: mine.length ? others.map(personOfId).filter((p): p is Person => !!p) : null,
          };
        }
      }
      myShifts = (await shiftsOf(ctx, tripId, userId)).filter((s) => s.date >= from);

      // Brötchen: asked the evening before (the day before the trip, too).
      const tomorrow = addDays(today, 1);
      const isDabei = dabei.some((m) => m.userId === userId);
      if (isDabei && trip.startDate <= tomorrow && tomorrow <= trip.endDate) {
        const breakfast = (await dayMeals(ctx, tripId, tomorrow)).some((m) => m.slot === "fruehstueck" && m.planned);
        const answered = await ctx.db
          .query("rollOrders")
          .withIndex("by_tripId_and_date_and_userId", (q) => q.eq("tripId", tripId).eq("date", tomorrow).eq("userId", userId))
          .unique();
        if (breakfast && !answered) rollsFor = tomorrow;
      }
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

    // ---- Galerie ----
    let photoTotal = 0;
    let photoCapped = false;
    const photoPreview: string[] = [];
    if (mods.gallery !== false) {
      const photos = await ctx.db
        .query("photos")
        .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
        .order("desc")
        .take(PHOTO_COUNT_CAP);
      photoTotal = photos.length;
      photoCapped = photos.length >= PHOTO_COUNT_CAP;
      for (const p of photos.slice(0, 4)) {
        const url = await ctx.storage.getUrl(p.storageId);
        if (url) photoPreview.push(url);
      }
    }

    return {
      members: {
        dabei: dabei.length,
        vielleicht: memberships.filter((m) => m.status === "vielleicht").length,
        preview: personList(dabei.map((m) => m.userId)).slice(0, 4),
      },
      needs: {
        bed: mods.stay && roomCount > 0 && !hasBed,
        openGroupItem,
        rollsFor,
      },
      rides: { cars, needSeat },
      groceries: { done: groDone, total: groTotal },
      packing: { done: packDone, total: packTotal },
      roster: { days, myShifts },
      today: todayInfo,
      stay: { name: trip.stay?.name ?? null, rooms: roomCount, checkIn: trip.stay?.checkIn ?? null },
      gallery: { total: photoTotal, capped: photoCapped, preview: photoPreview },
    };
  },
});
