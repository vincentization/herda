import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson, type Person } from "./lib/people";
import { isCompanion } from "./lib/placeholders";
import { vStorage } from "./schema";

async function carsOf(ctx: MutationCtx, tripId: Id<"trips">) {
  return await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(50);
}

const MAX_NAME = 40;
const MAX_DESCRIPTION = 120;
const MAX_FROM = 80;

type Storage = "help" | "geht" | "genug";

/** Stauraum of a car; older cars stored a bag count instead. */
function storageOf(car: Doc<"cars">): Storage | null {
  if (car.storage) return car.storage;
  if (car.luggage === undefined) return null;
  return car.luggage <= 3 ? "help" : car.luggage <= 6 ? "geht" : "genug";
}

const vCarFields = {
  name: v.string(),
  description: v.optional(v.string()),
  homeTown: v.optional(v.string()), // Wohnort
  from: v.string(),
  seats: v.number(), // incl. driver
  storage: vStorage,
  outDate: v.optional(v.string()), // Hinfahrt, ISO "2026-12-19"
  outTime: v.optional(v.string()), // "08:00"
  backDate: v.optional(v.string()), // Rückfahrt
  backTime: v.optional(v.string()),
  driverId: v.optional(v.id("users")), // omit = Fahrer gesucht
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanWhen(date: string | undefined, time: string | undefined, label: string) {
  const d = date?.trim() || undefined;
  const t = time?.trim() || undefined;
  if (d && !ISO_DATE.test(d)) throw new ConvexError(`${label}: ungültiges Datum`);
  if (t && !HH_MM.test(t)) throw new ConvexError(`${label}: ungültige Uhrzeit`);
  return { date: d, time: t };
}

function cleanCar(args: {
  name: string;
  description?: string;
  homeTown?: string;
  from: string;
  seats: number;
  storage: Storage;
  outDate?: string;
  outTime?: string;
  backDate?: string;
  backTime?: string;
}) {
  const name = args.name.trim();
  const description = args.description?.trim().replace(/\s+/g, " ") || undefined;
  const from = args.from.trim();
  const homeTown = args.homeTown?.trim() || undefined;
  if (homeTown && homeTown.length > MAX_FROM) throw new ConvexError(`Wohnort ist zu lang (max. ${MAX_FROM} Zeichen)`);
  if (!name || name.length > MAX_NAME) throw new ConvexError(`Bitte gib dem Fahrzeug einen Namen (max. ${MAX_NAME} Zeichen)`);
  if (description && description.length > MAX_DESCRIPTION) throw new ConvexError(`Beschreibung ist zu lang (max. ${MAX_DESCRIPTION} Zeichen)`);
  if (from.length > MAX_FROM) throw new ConvexError(`Abfahrt ist zu lang (max. ${MAX_FROM} Zeichen)`);
  if (!Number.isInteger(args.seats) || args.seats < 2 || args.seats > 9) throw new ConvexError("Sitze: 2 bis 9 (inkl. Fahrer)");
  const out = cleanWhen(args.outDate, args.outTime, "Hinfahrt");
  const back = cleanWhen(args.backDate, args.backTime, "Rückfahrt");
  if (out.date && back.date && `${back.date} ${back.time ?? "99:99"}` < `${out.date} ${out.time ?? "00:00"}`) {
    throw new ConvexError("Die Rückfahrt liegt vor der Hinfahrt");
  }
  return {
    name,
    description,
    homeTown,
    from,
    seats: args.seats,
    storage: args.storage,
    luggage: undefined,
    outDate: out.date,
    outTime: out.time,
    backDate: back.date,
    backTime: back.time,
  };
}

const NO_COMPANION_DRIVER = "Kinder und Hunde können nicht fahren.";

/**
 * Makes `driverId` the driver of a car in this trip: they must be in the trip (not abgesagt)
 * and not drive another car. Frees any seat they had and ends "Ich reise individuell an".
 */
async function prepareDriver(ctx: MutationCtx, tripId: Id<"trips">, driverId: Id<"users">, carId: Id<"cars"> | null) {
  const m = await ctx.db
    .query("memberships")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", driverId))
    .unique();
  if (m === null || m.status === "abgesagt") throw new ConvexError("Fahrer muss bei dieser Reise dabei sein");
  if (await isCompanion(ctx, driverId)) throw new ConvexError(NO_COMPANION_DRIVER);
  const cars = await carsOf(ctx, tripId);
  if (cars.some((c) => c.driverId === driverId && c._id !== carId)) throw new ConvexError("Diese Person fährt schon ein anderes Fahrzeug");
  await removeMySeats(ctx, tripId, driverId);
  if (m.takesTrain) await ctx.db.patch("memberships", m._id, { takesTrain: false });
}

/** Driver, whoever added the car, or the Orga-Team may edit / delete it. */
async function editableCar(ctx: MutationCtx, carId: Id<"cars">) {
  const car = await ctx.db.get("cars", carId);
  if (!car) throw new ConvexError("Fahrzeug nicht gefunden");
  const { userId, membership } = await requireWritableMember(ctx, car.tripId);
  if (!canEditCar(car, userId, membership.role)) {
    throw new ConvexError("Nur Fahrer, wer das Fahrzeug angelegt hat, oder das Orga-Team kann es ändern");
  }
  return { car, userId };
}

function canEditCar(car: Doc<"cars">, userId: Id<"users">, role: "orga" | "member") {
  return role === "orga" || car.driverId === userId || (car.createdBy ?? car.driverId) === userId;
}

async function removeMySeats(ctx: MutationCtx, tripId: Id<"trips">, userId: Id<"users">) {
  const seats = await ctx.db
    .query("carSeats")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
    .take(10);
  for (const s of seats) await ctx.db.delete("carSeats", s._id);
}

/** Wer fährt: cars with driver (or none yet) + passengers, who still needs a seat, and the caller's own state. */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    cars: v.array(
      v.object({
        id: v.id("cars"),
        name: v.string(),
        description: v.union(v.string(), v.null()),
        homeTown: v.union(v.string(), v.null()), // Wohnort
        from: v.string(),
        seats: v.number(),
        storage: v.union(vStorage, v.null()),
        outDate: v.union(v.string(), v.null()),
        outTime: v.union(v.string(), v.null()),
        backDate: v.union(v.string(), v.null()),
        backTime: v.union(v.string(), v.null()),
        driver: v.union(vPerson, v.null()), // null = Fahrer gesucht
        passengers: v.array(vPerson),
        canEdit: v.boolean(),
      }),
    ),
    // Who can be picked as driver: everyone not "abgesagt"; drivesCarId = car they already drive.
    // homeTown = the person's Wohnort from their profile (prefills the car's Wohnort).
    candidates: v.array(v.object({ person: vPerson, drivesCarId: v.union(v.id("cars"), v.null()), homeTown: v.union(v.string(), v.null()) })),
    needSeat: v.array(vPerson),
    individual: v.array(vPerson), // "Individuelle Anreise"
    dabei: v.number(), // members with status "dabei"
    placed: v.number(), // of those: drivers + passengers + train
    me: v.object({
      carId: v.union(v.id("cars"), v.null()), // car the user sits in or drives
      drives: v.boolean(),
      individual: v.boolean(),
    }),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId, membership, trip } = await requireMember(ctx, tripId);
    const memberships = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(200);
    const carDocs = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(50);
    const seatsByCar = new Map<Id<"cars">, Id<"users">[]>();
    const allIds: Id<"users">[] = memberships.map((m) => m.userId);
    for (const car of carDocs) {
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", car._id)).take(20);
      const ids = seats.map((s) => s.userId);
      seatsByCar.set(car._id, ids);
      if (car.driverId) allIds.push(car.driverId);
      allIds.push(...ids);
    }
    const people = await peopleByIds(ctx, allIds);
    const placedIds = new Set<Id<"users">>();
    let myCar: Id<"cars"> | null = null;
    let drives = false;
    const cars = [];
    for (const car of carDocs) {
      const driver = car.driverId ? (people.get(car.driverId) ?? null) : null;
      const ids = seatsByCar.get(car._id) ?? [];
      if (car.driverId) placedIds.add(car.driverId);
      ids.forEach((id) => placedIds.add(id));
      if (car.driverId !== undefined && car.driverId === userId) {
        myCar = car._id;
        drives = true;
      } else if (ids.includes(userId)) {
        myCar = car._id;
      }
      cars.push({
        id: car._id,
        name: car.name,
        description: car.description ?? null,
        homeTown: car.homeTown ?? null,
        from: car.from,
        seats: car.seats,
        storage: storageOf(car),
        outDate: car.outDate ?? null,
        outTime: car.outTime ?? null,
        backDate: car.backDate ?? null,
        backTime: car.backTime ?? null,
        driver,
        passengers: ids.map((id) => people.get(id)).filter((p): p is Person => !!p),
        canEdit: !trip.archived && canEditCar(car, userId, membership.role),
      });
    }
    const dabei = memberships.filter((m) => m.status === "dabei");
    const needSeat: Person[] = [];
    const individual: Person[] = [];
    let placed = 0;
    for (const m of dabei) {
      if (m.takesTrain && !placedIds.has(m.userId)) {
        const p = people.get(m.userId);
        if (p) individual.push(p);
      }
      if (placedIds.has(m.userId) || m.takesTrain) placed++;
      else {
        const p = people.get(m.userId);
        if (p) needSeat.push(p);
      }
    }
    const drivesCar = new Map(carDocs.flatMap((c) => (c.driverId ? [[c.driverId, c._id] as const] : [])));
    const candidates = [];
    for (const m of memberships) {
      if (m.status === "abgesagt") continue;
      const person = people.get(m.userId);
      const user = person ? await ctx.db.get("users", m.userId) : null;
      if (user?.companion) continue; // Kinder and Hunde ride along, they don't drive
      if (person) candidates.push({ person, drivesCarId: drivesCar.get(m.userId) ?? null, homeTown: user?.homeTown?.trim() || null });
    }
    candidates.sort((a, b) => a.person.name.localeCompare(b.person.name, "de"));
    return {
      cars,
      candidates,
      needSeat,
      individual,
      dabei: dabei.length,
      placed,
      me: { carId: myCar, drives, individual: membership.takesTrain ?? false },
    };
  },
});

/** "Fahrzeug hinzufügen": any member adds a vehicle and picks who drives it. */
export const addCar = mutation({
  args: { tripId: v.id("trips"), ...vCarFields },
  returns: v.id("cars"),
  handler: async (ctx, { tripId, driverId, ...fields }) => {
    const { userId } = await requireWritableMember(ctx, tripId);
    const clean = cleanCar(fields);
    if (driverId) await prepareDriver(ctx, tripId, driverId, null);
    return await ctx.db.insert("cars", { tripId, driverId, createdBy: userId, ...clean });
  },
});

/** Edit a vehicle (driver, creator or Orga). A new driver leaves their seat; no driver = Fahrer gesucht. */
export const updateCar = mutation({
  args: { carId: v.id("cars"), ...vCarFields },
  returns: v.null(),
  handler: async (ctx, { carId, driverId, ...fields }) => {
    const { car } = await editableCar(ctx, carId);
    const clean = cleanCar(fields);
    if (driverId !== undefined && driverId !== car.driverId) await prepareDriver(ctx, car.tripId, driverId, carId);
    const passengers = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
    if (passengers.length > clean.seats - 1) {
      throw new ConvexError(`Es sitzen schon ${passengers.length} Leute mit drin. Mindestens ${passengers.length + 1} Sitze.`);
    }
    await ctx.db.patch("cars", carId, { driverId, ...clean });
    return null;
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
    if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Du fährst selbst. Gib das Fahrzeug zuerst ab oder lösch es.");
    const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
    if (seats.some((s) => s.userId === userId)) return null;
    if (seats.length >= car.seats - 1) throw new ConvexError("Dieses Auto ist schon voll");
    await removeMySeats(ctx, car.tripId, userId);
    await ctx.db.insert("carSeats", { tripId: car.tripId, carId, userId });
    if (membership.takesTrain) await ctx.db.patch("memberships", membership._id, { takesTrain: false });
    return null;
  },
});

/**
 * Drag & drop on "Wer fährt": put any member into a car as passenger (`car`), behind
 * the wheel of a car without driver (`driver`), back to "Brauchen einen Platz"
 * (`none`) or into "Individuelle Anreise". A driver who is moved elsewhere leaves
 * their car without driver ("Fahrer gesucht"). Any member may arrange the others,
 * like every other list of the trip.
 */
export const place = mutation({
  args: {
    tripId: v.id("trips"),
    userId: v.id("users"),
    to: v.union(
      v.object({ kind: v.literal("car"), carId: v.id("cars") }),
      v.object({ kind: v.literal("driver"), carId: v.id("cars") }),
      v.object({ kind: v.literal("none") }),
      v.object({ kind: v.literal("individual") }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { tripId, userId, to }) => {
    await requireWritableMember(ctx, tripId);
    const m = await ctx.db
      .query("memberships")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
      .unique();
    if (m === null) throw new ConvexError("Diese Person ist nicht bei der Reise dabei");
    const cars = await carsOf(ctx, tripId);
    const drives = cars.find((c) => c.driverId === userId);

    if (to.kind === "driver") {
      const car = cars.find((c) => c._id === to.carId);
      if (!car) throw new ConvexError("Fahrzeug nicht gefunden");
      if (car.driverId === userId) return null;
      if (car.driverId !== undefined) throw new ConvexError(`${car.name} hat schon einen Fahrer. Zieh ihn zuerst weg.`);
      if (m.status === "abgesagt") throw new ConvexError("Fahrer muss bei dieser Reise dabei sein");
      if (await isCompanion(ctx, userId)) throw new ConvexError(NO_COMPANION_DRIVER);
      if (drives) await ctx.db.patch("cars", drives._id, { driverId: undefined });
      await removeMySeats(ctx, tripId, userId);
      await ctx.db.patch("cars", car._id, { driverId: userId });
      if (m.takesTrain) await ctx.db.patch("memberships", m._id, { takesTrain: false });
      return null;
    }

    if (to.kind === "car") {
      const car = cars.find((c) => c._id === to.carId);
      if (!car) throw new ConvexError("Fahrzeug nicht gefunden");
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", car._id)).take(20);
      if (seats.some((s) => s.userId === userId)) return null;
      if (seats.length >= car.seats - 1) throw new ConvexError(`${car.name} ist schon voll`);
      if (drives) await ctx.db.patch("cars", drives._id, { driverId: undefined });
      await removeMySeats(ctx, tripId, userId);
      await ctx.db.insert("carSeats", { tripId, carId: car._id, userId });
      if (m.takesTrain) await ctx.db.patch("memberships", m._id, { takesTrain: false });
      return null;
    }

    if (drives) await ctx.db.patch("cars", drives._id, { driverId: undefined });
    await removeMySeats(ctx, tripId, userId);
    const individual = to.kind === "individual";
    if ((m.takesTrain ?? false) !== individual) await ctx.db.patch("memberships", m._id, { takesTrain: individual });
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

/** Delete a vehicle (driver, creator or Orga). Passengers lose their seats. */
export const removeCar = mutation({
  args: { carId: v.id("cars") },
  returns: v.null(),
  handler: async (ctx, { carId }) => {
    if ((await ctx.db.get("cars", carId)) === null) return null;
    await editableCar(ctx, carId);
    const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).take(20);
    for (const s of seats) await ctx.db.delete("carSeats", s._id);
    await ctx.db.delete("cars", carId);
    return null;
  },
});

/** "Ich reise individuell an" toggle. Travelling on your own frees the caller's seat. */
export const setIndividual = mutation({
  args: { tripId: v.id("trips"), individual: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { tripId, individual }) => {
    const { userId, membership } = await requireWritableMember(ctx, tripId);
    if (individual) {
      const cars = await carsOf(ctx, tripId);
      if (cars.some((c) => c.driverId === userId)) throw new ConvexError("Du fährst selbst. Gib das Fahrzeug zuerst ab oder lösch es.");
      await removeMySeats(ctx, tripId, userId);
    }
    await ctx.db.patch("memberships", membership._id, { takesTrain: individual });
    return null;
  },
});
