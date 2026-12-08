import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireOrga } from "./lib/access";
import { peopleByIds, personOf, vPerson } from "./lib/people";
import { vDutyKind } from "./schema";

type DutyKind = Infer<typeof vDutyKind>;
const KINDS: DutyKind[] = ["Kochen", "Abwasch", "Aufräumen"];
/** Slots per day, in fill order: 2 × Kochen, 2 × Abwasch, 1 × Aufräumen. */
const SLOTS: Array<[DutyKind, number]> = [
  ["Kochen", 2],
  ["Abwasch", 2],
  ["Aufräumen", 1],
];
const MAX_DAYS = 60;
const MAX_TEXT = 200;

/** All ISO days from start to end, inclusive (UTC arithmetic, capped). */
function tripDays(start: string, end: string): string[] {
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

const vMeal = v.object({
  breakfast: v.union(v.string(), v.null()),
  lunch: v.union(v.string(), v.null()),
  dinner: v.union(v.string(), v.null()),
  diet: v.union(v.string(), v.null()),
});

/** Meals and duties of one trip day. `duties` always has Kochen, Abwasch, Aufräumen in that order. */
export const getDay = query({
  args: { tripId: v.id("trips"), date: v.string() },
  returns: v.object({
    meal: vMeal,
    duties: v.array(v.object({ kind: vDutyKind, people: v.array(vPerson) })),
  }),
  handler: async (ctx, { tripId, date }) => {
    await requireMember(ctx, tripId);
    const meal = await ctx.db
      .query("meals")
      .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
      .first();
    const duties = await ctx.db
      .query("duties")
      .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId).eq("date", date))
      .take(100);
    const people = await peopleByIds(
      ctx,
      duties.map((d) => d.userId),
    );
    return {
      meal: {
        breakfast: meal?.breakfast ?? null,
        lunch: meal?.lunch ?? null,
        dinner: meal?.dinner ?? null,
        diet: meal?.diet ?? null,
      },
      duties: KINDS.map((kind) => ({
        kind,
        people: duties.filter((d) => d.kind === kind).flatMap((d) => {
          const p = people.get(d.userId);
          return p ? [p] : [];
        }),
      })),
    };
  },
});

/** The caller's duties across the whole trip, by day then Kochen/Abwasch/Aufräumen. */
export const myShifts = query({
  args: { tripId: v.id("trips") },
  returns: v.array(v.object({ date: v.string(), kind: vDutyKind })),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    const mine = await ctx.db
      .query("duties")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
      .take(200);
    return mine
      .map((d) => ({ date: d.date, kind: d.kind }))
      .sort((a, b) => a.date.localeCompare(b.date) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  },
});

/** Orga: set the meals of one day (empty strings clear a field). */
export const setMeal = mutation({
  args: {
    tripId: v.id("trips"),
    date: v.string(),
    breakfast: v.string(),
    lunch: v.string(),
    dinner: v.string(),
    diet: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { trip } = await requireOrga(ctx, args.tripId);
    if (trip.archived) throw new ConvexError("Frühere Reise. Listen sind nur lesbar.");
    if (args.date < trip.startDate || args.date > trip.endDate) throw new ConvexError("Tag liegt nicht in der Reise");
    const field = (s: string) => {
      const t = s.trim();
      if (t.length > MAX_TEXT) throw new ConvexError("Text ist zu lang");
      return t || undefined;
    };
    const fields = {
      breakfast: field(args.breakfast),
      lunch: field(args.lunch),
      dinner: field(args.dinner),
      diet: field(args.diet),
    };
    const existing = await ctx.db
      .query("meals")
      .withIndex("by_tripId_and_date", (q) => q.eq("tripId", args.tripId).eq("date", args.date))
      .first();
    if (existing) {
      await ctx.db.replace("meals", existing._id, { tripId: args.tripId, date: args.date, ...fields });
    } else {
      await ctx.db.insert("meals", { tripId: args.tripId, date: args.date, ...fields });
    }
    return null;
  },
});

/**
 * Orga: fair redistribution of all duties over every trip day among members who are "dabei".
 * Per day 2 × Kochen, 2 × Abwasch, 1 × Aufräumen (fewer when the group is small), nobody twice
 * a day, balancing total and per-kind counts and avoiding repeated pairs. Deterministic.
 * Replaces the trip's existing duties. Returns the number of duties created.
 */
export const redistribute = mutation({
  args: { tripId: v.id("trips") },
  returns: v.number(),
  handler: async (ctx, { tripId }) => {
    const { trip } = await requireOrga(ctx, tripId);
    if (trip.archived) throw new ConvexError("Frühere Reise. Listen sind nur lesbar.");

    const members = await ctx.db
      .query("memberships")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(200);
    const people: Array<{ id: Id<"users">; name: string }> = [];
    for (const m of members) {
      if (m.status !== "dabei") continue;
      const u = await ctx.db.get("users", m.userId);
      if (u) people.push({ id: u._id, name: personOf(u).name.toLowerCase() });
    }
    people.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

    // Remove the current plan.
    const existing = await ctx.db
      .query("duties")
      .withIndex("by_tripId_and_date", (q) => q.eq("tripId", tripId))
      .take(1000);
    for (const d of existing) await ctx.db.delete("duties", d._id);
    if (people.length === 0) return 0;

    const total = new Map<Id<"users">, number>();
    const perKind = new Map<string, number>(); // `${id}|${kind}`
    const lastDay = new Map<Id<"users">, number>();
    const pairs = new Map<string, number>(); // sorted `${a}|${b}`
    const pairKey = (a: Id<"users">, b: Id<"users">) => (a < b ? `${a}|${b}` : `${b}|${a}`);

    const days = tripDays(trip.startDate, trip.endDate);
    let created = 0;
    for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
      const used = new Set<Id<"users">>();
      for (const [kind, wanted] of SLOTS) {
        const team: Id<"users">[] = [];
        for (let s = 0; s < wanted; s++) {
          let best: { id: Id<"users">; key: number[] } | null = null;
          for (let idx = 0; idx < people.length; idx++) {
            const p = people[idx];
            if (used.has(p.id)) continue;
            const pairRepeats = team.reduce((n, other) => n + (pairs.get(pairKey(p.id, other)) ?? 0), 0);
            const key = [
              total.get(p.id) ?? 0,
              pairRepeats,
              perKind.get(`${p.id}|${kind}`) ?? 0,
              lastDay.get(p.id) ?? -1, // longest rest first
              idx,
            ];
            if (best === null || lessThan(key, best.key)) best = { id: p.id, key };
          }
          if (best === null) break; // everybody already has a duty today
          team.push(best.id);
          used.add(best.id);
        }
        for (let i = 0; i < team.length; i++) {
          const id = team[i];
          total.set(id, (total.get(id) ?? 0) + 1);
          perKind.set(`${id}|${kind}`, (perKind.get(`${id}|${kind}`) ?? 0) + 1);
          lastDay.set(id, dayIdx);
          for (let j = i + 1; j < team.length; j++) {
            const k = pairKey(id, team[j]);
            pairs.set(k, (pairs.get(k) ?? 0) + 1);
          }
          await ctx.db.insert("duties", { tripId, date: days[dayIdx], kind, userId: id });
          created++;
        }
      }
    }
    return created;
  },
});

function lessThan(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}
