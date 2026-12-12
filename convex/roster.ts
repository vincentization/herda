// Küchendienst: every meal of every trip day is its own entry (title, recipe, time,
// how many Köche and Küchendienst helpers it needs). People sign up per meal, as cook
// or as helper (never both for the same meal). The fair share per person follows from
// the total needed over all meals and the size of the group.
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";
import { vMealSlot, vShiftRole } from "./schema";

export type MealSlot = Infer<typeof vMealSlot>;
export type ShiftRole = Infer<typeof vShiftRole>;

export const SLOTS: MealSlot[] = ["fruehstueck", "mittag", "abend"];
export const SLOT_LABEL: Record<MealSlot, string> = { fruehstueck: "Frühstück", mittag: "Mittagessen", abend: "Abendessen" };
const ROLE_LABEL: Record<ShiftRole, string> = { koch: "Kochen", dienst: "Küchendienst" };

/** Settings of a meal nobody has edited yet. */
const DEFAULTS: Record<MealSlot, { time: string; cooks: number; dutyRequired: boolean; helpers: number }> = {
  fruehstueck: { time: "08:30", cooks: 1, dutyRequired: false, helpers: 0 },
  mittag: { time: "12:30", cooks: 1, dutyRequired: true, helpers: 1 },
  abend: { time: "19:00", cooks: 2, dutyRequired: true, helpers: 2 },
};

const MAX_DAYS = 60;
const MAX_TITLE = 80;
const MAX_DESCRIPTION = 500;
const MAX_PEOPLE = 20;
const MAX_ROLLS = 20;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** All ISO days from start to end, inclusive (UTC arithmetic, capped). */
export function tripDays(start: string, end: string): string[] {
  const out: string[] = [];
  const [ys, ms, ds] = start.split("-").map(Number);
  const [ye, me, de] = end.split("-").map(Number);
  let t = Date.UTC(ys, ms - 1, ds);
  const e = Date.UTC(ye, me - 1, de);
  while (t <= e && out.length < MAX_DAYS) {
    out.push(new Date(t).toISOString().slice(0, 10));
    t += 86_400_000;
  }
  return out;
}

/** A meal as stored, or its defaults when nobody has touched it yet. */
type Meal = {
  id: Id<"mealSlots"> | null;
  date: string;
  slot: MealSlot;
  title: string | null;
  description: string | null;
  recipeId: Id<"recipes"> | null;
  time: string | null;
  cooks: number;
  hidden: boolean;
  dutyRequired: boolean;
  helpers: number;
};

function fromDoc(doc: Doc<"mealSlots">): Meal {
  return {
    id: doc._id,
    date: doc.date,
    slot: doc.slot,
    title: doc.title ?? null,
    description: doc.description ?? null,
    recipeId: doc.recipeId ?? null,
    time: doc.time ?? null,
    cooks: doc.cooks,
    hidden: doc.hidden,
    dutyRequired: hasDuty(doc),
    helpers: hasDuty(doc) ? doc.helpers : 0,
  };
}

/** Frühstück has only cooks (no Küchendienst), whatever older documents say. */
function hasDuty(m: { slot: MealSlot; dutyRequired: boolean }): boolean {
  return m.slot !== "fruehstueck" && m.dutyRequired;
}

function defaultMeal(date: string, slot: MealSlot): Meal {
  const d = DEFAULTS[slot];
  return {
    id: null,
    date,
    slot,
    title: null,
    description: null,
    recipeId: null,
    time: d.time,
    cooks: d.cooks,
    hidden: false,
    dutyRequired: d.dutyRequired,
    helpers: d.dutyRequired ? d.helpers : 0,
  };
}

/** A stored meal (Doc) or a Meal view, stored or default (`id: null`). */
type MealLike = { hidden: boolean; slot: MealSlot; title?: string | null; id?: Id<"mealSlots"> | null; _id?: Id<"mealSlots"> };

/**
 * A meal needs Köche and Küchendienst only once it is served and someone said what there is.
 * Frühstück needs no title: it counts as planned once someone has set it up ("Anlegen"),
 * i.e. once it is stored. Until then it is "Noch nicht geplant" and nobody is asked for Brötchen.
 */
function needsPeople(m: MealLike): boolean {
  if (m.hidden) return false;
  if (m.title) return true;
  return m.slot === "fruehstueck" && (m._id !== undefined || (m.id ?? null) !== null);
}

/** Whether a sign-up still counts (not on a hidden or empty meal, no Küchendienst at Frühstück). */
function shiftCounts(m: MealLike & { dutyRequired: boolean }, role: ShiftRole): boolean {
  return needsPeople(m) && (role === "koch" || hasDuty(m));
}

/** Every meal of the trip in order (day, then Frühstück → Abendessen), stored or default. */
async function mealsOfTrip(ctx: QueryCtx, trip: Doc<"trips">): Promise<Meal[]> {
  const out: Meal[] = [];
  for (const date of tripDays(trip.startDate, trip.endDate)) {
    const docs = await ctx.db
      .query("mealSlots")
      .withIndex("by_tripId_and_date", (q) => q.eq("tripId", trip._id).eq("date", date))
      .take(10);
    for (const slot of SLOTS) {
      const doc = docs.find((d) => d.slot === slot);
      out.push(doc ? fromDoc(doc) : defaultMeal(date, slot));
    }
  }
  return out;
}

async function mealDoc(ctx: QueryCtx, tripId: Id<"trips">, date: string, slot: MealSlot) {
  const docs = await ctx.db
    .query("mealSlots")
    .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
    .take(10);
  return docs.find((d) => d.slot === slot) ?? null;
}

/** The stored meal for (date, slot), created with defaults if needed. */
async function ensureMeal(ctx: MutationCtx, trip: Doc<"trips">, date: string, slot: MealSlot): Promise<Doc<"mealSlots">> {
  if (date < trip.startDate || date > trip.endDate) throw new ConvexError("Tag liegt nicht in der Reise");
  const existing = await mealDoc(ctx, trip._id, date, slot);
  if (existing) return existing;
  const d = DEFAULTS[slot];
  const id = await ctx.db.insert("mealSlots", {
    tripId: trip._id,
    date,
    slot,
    time: d.time,
    cooks: d.cooks,
    hidden: false,
    dutyRequired: d.dutyRequired,
    helpers: d.helpers,
  });
  const doc = await ctx.db.get("mealSlots", id);
  if (!doc) throw new ConvexError("Mahlzeit nicht gefunden");
  return doc;
}

/** Members who share the work: everyone "dabei" (invited people included), but no Kinder or Hunde. */
async function workers(ctx: QueryCtx, tripId: Id<"trips">): Promise<Id<"users">[]> {
  const ms = await ctx.db
    .query("memberships")
    .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
    .take(200);
  const out: Id<"users">[] = [];
  for (const m of ms) {
    if (m.status !== "dabei") continue;
    if ((await ctx.db.get("users", m.userId))?.companion) continue;
    out.push(m.userId);
  }
  return out;
}

/** Fair share: everyone does `base`, `extra` people one more. */
function share(total: number, people: number) {
  if (people === 0) return { base: 0, extra: total };
  return { base: Math.floor(total / people), extra: total % people };
}

/** Brötchen to bake for the Frühstück of one day: the wishes of everyone "dabei". */
async function rollsOf(ctx: QueryCtx, tripId: Id<"trips">, date: string, workerIds: Id<"users">[]) {
  const docs = await ctx.db
    .query("rollOrders")
    .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
    .take(200);
  const dabei = new Set(workerIds);
  return docs.reduce((sum, d) => sum + (dabei.has(d.userId) ? d.count : 0), 0);
}

/* ---------- queries ---------- */

const vMealView = v.object({
  date: v.string(),
  slot: vMealSlot,
  label: v.string(),
  title: v.union(v.string(), v.null()),
  description: v.union(v.string(), v.null()),
  recipeId: v.union(v.id("recipes"), v.null()),
  time: v.union(v.string(), v.null()),
  cooks: v.number(),
  hidden: v.boolean(),
  dutyRequired: v.boolean(),
  helpers: v.number(),
  // Served and set up: Mittag/Abend with a title, Frühstück once created (see needsPeople).
  planned: v.boolean(),
  cookPeople: v.array(vPerson),
  helperPeople: v.array(vPerson),
  // Frühstück only: Brötchen to bake that morning (null for other meals and a Frühstück not set up).
  rolls: v.union(v.null(), v.number()),
});

const vRoleStats = v.object({
  needed: v.number(), // over all served meals with a title
  filled: v.number(),
  base: v.number(), // everyone does at least this often …
  extra: v.number(), // … and this many people once more
});

/** The whole plan: meals per day, open places, fair share and who still has some open. */
export const plan = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    days: v.array(v.object({ date: v.string(), meals: v.array(vMealView) })),
    groupSize: v.number(),
    koch: vRoleStats,
    dienst: vRoleStats,
    people: v.array(
      v.object({
        person: vPerson,
        isSelf: v.boolean(),
        pending: v.boolean(), // invited, not registered yet
        koch: v.number(),
        dienst: v.number(),
      }),
    ),
    canManage: v.boolean(),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId, trip, membership } = await requireMember(ctx, tripId);
    const meals = await mealsOfTrip(ctx, trip);
    const shifts = await ctx.db
      .query("mealShifts")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(2000);
    const workerIds = await workers(ctx, tripId);
    const people = await peopleByIds(ctx, [...workerIds, ...shifts.map((s) => s.userId)]);

    const byMeal = new Map<Id<"mealSlots">, Doc<"mealShifts">[]>();
    for (const s of shifts) byMeal.set(s.mealId, [...(byMeal.get(s.mealId) ?? []), s]);
    const mealById = new Map(meals.flatMap((m) => (m.id ? [[m.id, m] as const] : [])));

    const count = new Map<string, number>(); // `${userId}|${role}`, counted meals only
    for (const s of shifts) {
      const meal = mealById.get(s.mealId);
      if (!meal || !shiftCounts(meal, s.role)) continue;
      const k = `${s.userId}|${s.role}`;
      count.set(k, (count.get(k) ?? 0) + 1);
    }

    const toPeople = (list: Doc<"mealShifts">[], role: ShiftRole) =>
      list.filter((s) => s.role === role).flatMap((s) => {
        const p = people.get(s.userId);
        return p ? [p] : [];
      });

    const days: Array<{ date: string; meals: Infer<typeof vMealView>[] }> = [];
    let needKoch = 0;
    let needDienst = 0;
    let filledKoch = 0;
    let filledDienst = 0;
    for (const m of meals) {
      const list = m.id ? (byMeal.get(m.id) ?? []) : [];
      const cookPeople = toPeople(list, "koch");
      const helperPeople = toPeople(list, "dienst");
      if (needsPeople(m)) {
        needKoch += m.cooks;
        needDienst += m.helpers;
        filledKoch += Math.min(cookPeople.length, m.cooks);
        filledDienst += Math.min(helperPeople.length, m.helpers);
      }
      let day = days[days.length - 1];
      if (!day || day.date !== m.date) {
        day = { date: m.date, meals: [] };
        days.push(day);
      }
      const { id: _id, ...rest } = m;
      // Brötchen only for a Frühstück that has been set up (nobody is asked otherwise).
      const rolls = m.slot === "fruehstueck" && needsPeople(m) ? await rollsOf(ctx, tripId, m.date, workerIds) : null;
      day.meals.push({ ...rest, label: SLOT_LABEL[m.slot], planned: needsPeople(m), cookPeople, helperPeople, rolls });
    }

    const pendingIds = new Set<Id<"users">>();
    for (const id of workerIds) {
      const u = await ctx.db.get("users", id);
      if (u?.pending) pendingIds.add(id);
    }
    const peopleOut = workerIds.flatMap((id) => {
      const person = people.get(id);
      if (!person) return [];
      return [
        {
          person,
          isSelf: id === userId,
          pending: pendingIds.has(id),
          koch: count.get(`${id}|koch`) ?? 0,
          dienst: count.get(`${id}|dienst`) ?? 0,
        },
      ];
    });
    peopleOut.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.person.name.localeCompare(b.person.name, "de"));

    const n = workerIds.length;
    return {
      days,
      groupSize: n,
      koch: { needed: needKoch, filled: filledKoch, ...share(needKoch, n) },
      dienst: { needed: needDienst, filled: filledDienst, ...share(needDienst, n) },
      people: peopleOut,
      canManage: membership.role === "orga" && !trip.archived,
    };
  },
});

/** The caller's sign-ups across the trip, in order (for "Deine Dienste"). */
export const myShifts = query({
  args: { tripId: v.id("trips") },
  returns: v.array(v.object({ date: v.string(), slot: vMealSlot, label: v.string(), role: vShiftRole })),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    return await shiftsOf(ctx, tripId, userId);
  },
});

/** Sign-ups of one person in a trip, ordered by day and meal; hidden meals left out. */
export async function shiftsOf(ctx: QueryCtx, tripId: Id<"trips">, userId: Id<"users">) {
  const mine = await ctx.db
    .query("mealShifts")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
    .take(200);
  const out: Array<{ date: string; slot: MealSlot; label: string; role: ShiftRole }> = [];
  for (const s of mine) {
    const meal = await ctx.db.get("mealSlots", s.mealId);
    if (!meal || !shiftCounts(meal, s.role)) continue;
    out.push({ date: meal.date, slot: meal.slot, label: SLOT_LABEL[meal.slot], role: s.role });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
}

/** Meals of one day with their cooks (Übersicht). Hidden meals left out. */
export async function dayMeals(ctx: QueryCtx, tripId: Id<"trips">, date: string) {
  const docs = await ctx.db
    .query("mealSlots")
    .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
    .take(10);
  const out: Array<{ slot: MealSlot; label: string; title: string | null; time: string | null; planned: boolean; cookIds: Id<"users">[] }> = [];
  for (const slot of SLOTS) {
    const doc = docs.find((d) => d.slot === slot);
    const meal = doc ? fromDoc(doc) : defaultMeal(date, slot);
    if (meal.hidden) continue;
    const shifts = doc ? await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", doc._id)).take(50) : [];
    out.push({
      slot,
      label: SLOT_LABEL[slot],
      title: meal.title,
      time: meal.time,
      planned: needsPeople(meal),
      cookIds: shifts.filter((s) => s.role === "koch").map((s) => s.userId),
    });
  }
  return out;
}

/* ---------- mutations ---------- */

function cleanText(s: string, max: number, label: string): string | undefined {
  const t = s.trim();
  if (t.length > max) throw new ConvexError(`${label} ist zu lang (max. ${max} Zeichen)`);
  return t || undefined;
}

/** Any member: what is served (title, description, recipe). */
export const setMenu = mutation({
  args: {
    tripId: v.id("trips"),
    date: v.string(),
    slot: vMealSlot,
    title: v.string(),
    description: v.string(),
    recipeId: v.union(v.id("recipes"), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { trip, userId } = await requireWritableMember(ctx, args.tripId);
    let title = cleanText(args.title, MAX_TITLE, "Titel");
    if (args.recipeId) {
      const recipe = await ctx.db.get("recipes", args.recipeId);
      const visible =
        recipe &&
        (await ctx.db
          .query("memberships")
          .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", recipe.tripId).eq("userId", userId))
          .unique());
      if (!recipe || !visible) throw new ConvexError("Rezept nicht gefunden");
      title = title ?? recipe.title;
    }
    const meal = await ensureMeal(ctx, trip, args.date, args.slot);
    if (!title && args.slot !== "fruehstueck") {
      const shift = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", meal._id)).first();
      if (shift) throw new ConvexError("Es sind schon Leute zum Kochen oder für den Küchendienst eingetragen. Trag sie zuerst aus.");
    }
    await ctx.db.patch("mealSlots", meal._id, {
      title,
      description: cleanText(args.description, MAX_DESCRIPTION, "Beschreibung"),
      recipeId: args.recipeId ?? undefined,
    });
    return null;
  },
});

/** Orga: time, how many people a meal needs, whether it is served at all. */
export const setSettings = mutation({
  args: {
    tripId: v.id("trips"),
    date: v.string(),
    slot: vMealSlot,
    time: v.string(),
    cooks: v.number(),
    hidden: v.boolean(),
    dutyRequired: v.boolean(),
    helpers: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { trip, membership } = await requireWritableMember(ctx, args.tripId);
    if (membership.role !== "orga") throw new ConvexError("Nur für das Orga-Team");
    const time = args.time.trim();
    if (time && !TIME.test(time)) throw new ConvexError("Uhrzeit bitte als HH:MM, z. B. 19:00");
    const whole = (n: number, label: string, min: number) => {
      if (!Number.isInteger(n) || n < min || n > MAX_PEOPLE) throw new ConvexError(`${label}: ${min} bis ${MAX_PEOPLE}`);
      return n;
    };
    const cooks = whole(args.cooks, "Köche", 0);
    const dutyRequired = args.slot !== "fruehstueck" && args.dutyRequired;
    const helpers = dutyRequired ? whole(args.helpers, "Küchendienst", 1) : 0;

    const meal = await ensureMeal(ctx, trip, args.date, args.slot);
    const shifts = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", meal._id)).take(50);
    const nCooks = shifts.filter((s) => s.role === "koch").length;
    // Frühstück: leftover Küchendienst sign-ups from before don't block anything.
    const nHelpers = args.slot === "fruehstueck" ? 0 : shifts.filter((s) => s.role === "dienst").length;
    if (args.hidden && shifts.length > 0) throw new ConvexError("Es sind schon Leute eingetragen. Trag sie zuerst aus.");
    if (nCooks > cooks) throw new ConvexError(`Es ${nCooks === 1 ? "ist schon 1 Koch" : `sind schon ${nCooks} Köche`} eingetragen. Trag zuerst jemanden aus.`);
    if (nHelpers > helpers) throw new ConvexError(`Es ${nHelpers === 1 ? "ist" : "sind"} schon ${nHelpers} für den Küchendienst eingetragen. Trag zuerst jemanden aus.`);
    await ctx.db.patch("mealSlots", meal._id, {
      time: time || undefined,
      cooks,
      hidden: args.hidden,
      dutyRequired,
      helpers,
    });
    return null;
  },
});

/**
 * Whom the caller may sign up / take off: themselves; anyone invited but not registered
 * yet (they cannot do it themselves); anyone at all for the Orga-Team.
 */
async function targetOf(ctx: MutationCtx, callerId: Id<"users">, role: "orga" | "member", userId: Id<"users"> | null) {
  const target = userId ?? callerId;
  if (target === callerId) return target;
  const user = await ctx.db.get("users", target);
  if (!user) throw new ConvexError("Person nicht gefunden");
  if (role !== "orga" && !user.pending) throw new ConvexError("Andere können sich selbst eintragen.");
  return target;
}

/** Sign up for a meal as cook or helper (yourself, or someone invited). */
export const join = mutation({
  args: { tripId: v.id("trips"), date: v.string(), slot: vMealSlot, role: vShiftRole, userId: v.optional(v.id("users")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId: callerId, trip, membership } = await requireWritableMember(ctx, args.tripId);
    const target = await targetOf(ctx, callerId, membership.role, args.userId ?? null);
    if (!(await workers(ctx, trip._id)).includes(target)) throw new ConvexError("Nur wer dabei ist, kann sich eintragen.");
    // Look up, don't create: signing up must not set up (and so plan) a Frühstück.
    const meal = await mealDoc(ctx, trip._id, args.date, args.slot);
    if (meal?.hidden) throw new ConvexError("Diese Mahlzeit ist ausgeblendet.");
    if (!meal || !needsPeople(meal)) {
      throw new ConvexError(
        args.slot === "fruehstueck" ? "Leg das Frühstück zuerst an." : "Trag zuerst ein, was es gibt. Ohne Mahlzeit braucht es niemanden in der Küche.",
      );
    }
    const need = args.role === "koch" ? meal.cooks : hasDuty(meal) ? meal.helpers : 0;
    const shifts = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", meal._id)).take(50);
    const own = shifts.find((s) => s.userId === target);
    if (own?.role === args.role) return null;
    if (own) {
      throw new ConvexError(
        `${target === callerId ? "Du bist" : "Diese Person ist"} hier schon für ${ROLE_LABEL[own.role]} eingetragen. Beides geht nicht.`,
      );
    }
    if (shifts.filter((s) => s.role === args.role).length >= need) {
      throw new ConvexError(need === 0 ? `Hier braucht es kein ${ROLE_LABEL[args.role]}.` : "Hier ist schon alles besetzt.");
    }
    await ctx.db.insert("mealShifts", { tripId: trip._id, mealId: meal._id, role: args.role, userId: target });
    return null;
  },
});

/** How many Brötchen you want for the Frühstück of `date` (asked the evening before). */
export const setRolls = mutation({
  args: { tripId: v.id("trips"), date: v.string(), count: v.number() },
  returns: v.null(),
  handler: async (ctx, { tripId, date, count }) => {
    const { userId, trip } = await requireWritableMember(ctx, tripId);
    if (date < trip.startDate || date > trip.endDate) throw new ConvexError("Tag liegt nicht in der Reise");
    if (!Number.isInteger(count) || count < 0 || count > MAX_ROLLS) throw new ConvexError(`Brötchen: 0 bis ${MAX_ROLLS}`);
    const existing = await ctx.db
      .query("rollOrders")
      .withIndex("by_tripId_and_date_and_userId", (q) => q.eq("tripId", tripId).eq("date", date).eq("userId", userId))
      .unique();
    if (existing) await ctx.db.patch("rollOrders", existing._id, { count });
    else await ctx.db.insert("rollOrders", { tripId, date, userId, count });
    return null;
  },
});

/** Take yourself (or someone invited) off a meal. */
export const leave = mutation({
  args: { tripId: v.id("trips"), date: v.string(), slot: vMealSlot, userId: v.optional(v.id("users")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId: callerId, trip, membership } = await requireWritableMember(ctx, args.tripId);
    const target = await targetOf(ctx, callerId, membership.role, args.userId ?? null);
    const meal = await mealDoc(ctx, trip._id, args.date, args.slot);
    if (!meal) return null;
    const shifts = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", meal._id)).take(50);
    for (const s of shifts) if (s.userId === target) await ctx.db.delete("mealShifts", s._id);
    return null;
  },
});

/**
 * Orga: fill every open place fairly. Picks, per place, whoever has the fewest of that
 * role so far (then fewest overall, then longest since their last shift), never the same
 * person twice for one meal. Existing sign-ups stay. Returns the number of places filled.
 */
export const fillOpen = mutation({
  args: { tripId: v.id("trips") },
  returns: v.number(),
  handler: async (ctx, { tripId }) => {
    const { trip, membership } = await requireWritableMember(ctx, tripId);
    if (membership.role !== "orga") throw new ConvexError("Nur für das Orga-Team");
    const ids = await workers(ctx, tripId);
    if (ids.length === 0) return 0;
    const names = await peopleByIds(ctx, ids);
    const order = [...ids].sort((a, b) => (names.get(a)?.name ?? "").localeCompare(names.get(b)?.name ?? "", "de") || a.localeCompare(b));

    const meals = (await mealsOfTrip(ctx, trip)).filter(needsPeople);
    const shifts = await ctx.db.query("mealShifts").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(2000);
    const mealById = new Map(meals.flatMap((m) => (m.id ? [[m.id, m] as const] : [])));
    const perRole = new Map<string, number>();
    const total = new Map<Id<"users">, number>();
    const last = new Map<Id<"users">, number>();
    const mealIndex = new Map(meals.map((m, i) => [m.id, i]));
    for (const s of shifts) {
      const meal = mealById.get(s.mealId);
      if (!meal || !shiftCounts(meal, s.role)) continue;
      perRole.set(`${s.userId}|${s.role}`, (perRole.get(`${s.userId}|${s.role}`) ?? 0) + 1);
      total.set(s.userId, (total.get(s.userId) ?? 0) + 1);
      last.set(s.userId, Math.max(last.get(s.userId) ?? -1, mealIndex.get(s.mealId) ?? -1));
    }

    let filled = 0;
    for (let i = 0; i < meals.length; i++) {
      const m = meals[i];
      const doc = m.id ? await ctx.db.get("mealSlots", m.id) : await ensureMeal(ctx, trip, m.date, m.slot);
      if (!doc) continue;
      const here = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", doc._id)).take(50);
      const used = new Set(here.map((s) => s.userId));
      for (const role of ["koch", "dienst"] as const) {
        const need = role === "koch" ? m.cooks : m.helpers;
        let open = need - here.filter((s) => s.role === role).length;
        while (open > 0) {
          let best: { id: Id<"users">; key: number[] } | null = null;
          for (let idx = 0; idx < order.length; idx++) {
            const id = order[idx];
            if (used.has(id)) continue;
            const key = [perRole.get(`${id}|${role}`) ?? 0, total.get(id) ?? 0, last.get(id) ?? -1, idx];
            if (best === null || lessThan(key, best.key)) best = { id, key };
          }
          if (best === null) break; // everybody is on this meal already
          await ctx.db.insert("mealShifts", { tripId, mealId: doc._id, role, userId: best.id });
          used.add(best.id);
          perRole.set(`${best.id}|${role}`, (perRole.get(`${best.id}|${role}`) ?? 0) + 1);
          total.set(best.id, (total.get(best.id) ?? 0) + 1);
          last.set(best.id, i);
          open--;
          filled++;
        }
      }
    }
    return filled;
  },
});

function lessThan(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

/**
 * One-off: move day-based `meals` / `duties` into meal entries. Each day's texts become the
 * titles of Frühstück / Mittagessen / Abendessen ("Ernährung" is dropped). Duties all belonged
 * to dinner: Kochen → cook, Abwasch / Aufräumen → Küchendienst. Old documents are deleted.
 */
export const migrateLegacy = internalMutation({
  args: {},
  returns: v.object({ meals: v.number(), shifts: v.number() }),
  handler: async (ctx) => {
    let meals = 0;
    let shifts = 0;
    for await (const old of ctx.db.query("meals")) {
      const trip = await ctx.db.get("trips", old.tripId);
      if (trip && old.date >= trip.startDate && old.date <= trip.endDate) {
        const titles: Record<MealSlot, string | undefined> = { fruehstueck: old.breakfast, mittag: old.lunch, abend: old.dinner };
        for (const slot of SLOTS) {
          if (!titles[slot]) continue;
          const doc = await ensureMeal(ctx, trip, old.date, slot);
          if (!doc.title) await ctx.db.patch("mealSlots", doc._id, { title: titles[slot] });
        }
        meals++;
      }
      await ctx.db.delete("meals", old._id);
    }
    for await (const d of ctx.db.query("duties")) {
      const trip = await ctx.db.get("trips", d.tripId);
      if (trip && d.date >= trip.startDate && d.date <= trip.endDate) {
        const doc = await ensureMeal(ctx, trip, d.date, "abend");
        const here = await ctx.db.query("mealShifts").withIndex("by_mealId", (q) => q.eq("mealId", doc._id)).take(50);
        if (!here.some((s) => s.userId === d.userId)) {
          const role: ShiftRole = d.kind === "Kochen" ? "koch" : "dienst";
          await ctx.db.insert("mealShifts", { tripId: d.tripId, mealId: doc._id, role, userId: d.userId });
          const count = here.filter((s) => s.role === role).length + 1;
          if (role === "koch" && count > doc.cooks) await ctx.db.patch("mealSlots", doc._id, { cooks: count });
          if (role === "dienst" && count > doc.helpers) await ctx.db.patch("mealSlots", doc._id, { helpers: count, dutyRequired: true });
          shifts++;
        }
      }
      await ctx.db.delete("duties", d._id);
    }
    return { meals, shifts };
  },
});

