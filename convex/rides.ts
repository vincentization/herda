import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson, type Person } from "./lib/people";

async function carsOf(ctx: MutationCtx, tripId: Id<"trips">) {
  return await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(50);
}

async function removeMySeats(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  const seats = await ctx.db
    .query("carSeats")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
    .take(10);
  for (const s of seats) await ctx.db.delete("carSeats", s._id);
}

/** Wer fährt: cars with driver + passengers, who still needs a seat, and the caller's own state. */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    cars: v.array(
      v.object({
        id: v.id("cars"),
        name: v.string(),
        from: v.string(),
        seats: v.number(),
        driver: vPerson,
        passengers: v.array(vPerson),
      }),
    ),
    needSeat: v.array(vPerson),
    dabei: v.number(), // members with status "dabei"
    placed: v.number(), // of those: drivers + passengers + train
    me: v.object({
      carId: v.union(v.id("cars"), v.null()), // car the user sits in or drives
      drives: v.boolean(),
      takesTrain: v.boolean(),
    }),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId, membership } = await requireMember(ctx, tripId);
    const memberships = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(200);
    const carDocs = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(50);
    const seatsByCar = new Map<Id<"cars">, Id<"users">[]>();
    const allIds: Id<"users">[] = memberships.map((m) => m.userId);
    for (const car of carDocs) {
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", car._id)).take(20);
      const ids = seats.map((s) => s.userId);
      seatsByCar.set(car._id, ids);
      allIds.push(car.driverId, ...ids);
    }
    const people = await peopleByIds(ctx, allIds);
    const placedIds = new Set<Id<"users">>();
    let myCar: Id<"cars"> | null = null;
    let drives = false;
    const cars = [];
    for (const car of carDocs) {
      const driver = people.get(car.driverId);
      if (!driver) continue;
      const ids = seatsByCar.get(car._id) ?? [];
      placedIds.add(car.driverId);
      ids.forEach((id) => placedIds.add(id));
      if (car.driverId === userId) {
        myCar = car._id;
        drives = true;
      } else if (ids.includes(userId)) {
        myCar = car._id;
      }
      cars.push({
        id: car._id,
        name: car.name,
        from: car.from,
        seats: car.seats,
        driver,
        passengers: ids.map((id) => people.get(id)).filter((p): p is Person => !!p),
      });
    }
    const dabei = memberships.filter((m) => m.status === "dabei");
    const needSeat: Person[] = [];
    let placed = 0;
    for (const m of dabei) {
      if (placedIds.has(m.userId) || m.takesTrain) placed++;
      else {
        const p = people.get(m.userId);
        if (p) needSeat.push(p);
      }
    }
    return {
      cars,
      needSeat,
      dabei: dabei.length,
      placed,
      me: { carId: myCar, drives, takesTrain: membership.takesTrain ?? false },
    };
  },
});

/** "Fahrt anbieten": the caller becomes the driver of a new car. */
export const offer = mutation({
  args: { tripId: v.id("trips"), name: v.string(), from: v.string(), seats: v.number() },
  returns: v.id("cars"),
  handler: async (ctx, args) => {
    const { userId, membership } = await requireWritableMember(ctx, args.tripId);
    const name = args.name.trim();
    const from = args.from.trim();
    if (!name || name.length > 40) throw new ConvexError("Bitte gib dem Auto einen Namen (max. 40 Zeichen)");
    if (from.length > 80) throw new ConvexError("Abfahrt ist zu lang (max. 80 Zeichen)");
    if (!Number.isInteger(args.seats) || args.seats < 2 || args.seats > 9) throw new ConvexError("Plätze: 2 bis 9");
    const cars = await carsOf(ctx, args.tripId);
    if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Du bietest schon eine Fahrt an");
    await removeMySeats(ctx, args.tripId, userId);
    if (membership.takesTrain) await ctx.db.patch("memberships", membership._id, { takesTrain: false });
    return await ctx.db.insert("cars", { tripId: args.tripId, driverId: userId, name, from, seats: args.seats });
  },
});

/** Take a free seat in a car (moves the caller out of any other car). */
export const takeSeat = mutation({
  args: { carId: v.id("cars") },
  returns: v.null(),
  handler: async (ctx, { carId }) => {
    const car = await ctx.db.get("cars", carId);
    if (!car) throw new ConvexError("Auto nicht gefunden");
    const { userId, membership } = await requireWritableMember(ctx, car.tripId);
    if (car.driverId === userId) return null;
    const cars = await carsOf(ctx, car.tripId);
    if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Du fährst selbst. Lösche zuerst deine Fahrt.");
    const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
    if (seats.some((s) => s.userId === userId)) return null;
    if (seats.length >= car.seats - 1) throw new ConvexError("Dieses Auto ist schon voll");
    await removeMySeats(ctx, car.tripId, userId);
    await ctx.db.insert("carSeats", { tripId: car.tripId, carId, userId });
    if (membership.takesTrain) await ctx.db.patch("memberships", membership._id, { takesTrain: false });
    return null;
  },
});

/** "Aussteigen": leave the car the caller sits in. */
export const leaveSeat = mutation({
  args: { tripId: v.id("trips") },
  returns: v.null(),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireWritableMember(ctx, tripId);
    await removeMySeats(ctx, tripId, userId);
    return null;
  },
});

/** "Fahrt löschen": only the driver can delete their car (passengers lose their seats). */
export const removeCar = mutation({
  args: { carId: v.id("cars") },
  returns: v.null(),
  handler: async (ctx, { carId }) => {
    const car = await ctx.db.get("cars", carId);
    if (!car) return null;
    const { userId } = await requireWritableMember(ctx, car.tripId);
    if (car.driverId !== userId) throw new ConvexError("Nur wer fährt, kann die Fahrt löschen");
    const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
    for (const s of seats) await ctx.db.delete("carSeats", s._id);
    await ctx.db.delete("cars", carId);
    return null;
  },
});

/** "Ich nehme den Zug" toggle. Taking the train frees the caller's seat. */
export const setTrain = mutation({
  args: { tripId: v.id("trips"), takesTrain: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { tripId, takesTrain }) => {
    const { userId, membership } = await requireWritableMember(ctx, tripId);
    if (takesTrain) {
      const cars = await carsOf(ctx, tripId);
      if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Du fährst selbst. Lösche zuerst deine Fahrt.");
      await removeMySeats(ctx, tripId, userId);
    }
    await ctx.db.patch("memberships", membership._id, { takesTrain });
    return null;
  },
});
