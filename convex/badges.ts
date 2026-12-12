// Abzeichen (Profil): seven things you do on trips, three levels each. Counted live from the
// trip data of the signed-in user; nothing is stored.
// They are meant to be a surprise: the client only learns the name of the highest level reached.
// Level counts, names of the next levels, what they need and the progress never leave the server.
import { v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { requireUserId } from "./lib/access";

export const vBadgeKey = v.union(
  v.literal("listen"),
  v.literal("fruehstueck"),
  v.literal("kueche"),
  v.literal("beerpong"),
  v.literal("reisen"),
  v.literal("fahrer"),
  v.literal("fotos"),
);
export type BadgeKey = Infer<typeof vBadgeKey>;

/** What a level counts: most badges count one thing; Beerpong starts with games, then wins. */
type Metric = "listen" | "fruehstueck" | "kueche" | "spiele" | "siege" | "reisen" | "fahrer" | "fotos";


type Level = { name: string; need: number; metric: Metric };

const BADGES: Array<{ key: BadgeKey; title: string; levels: [Level, Level, Level] }> = [
  {
    key: "listen",
    title: "Listen",
    levels: [
      { name: "Abhak-Azubi", need: 10, metric: "listen" },
      { name: "Häkchen-Held", need: 50, metric: "listen" },
      { name: "Listen-Legende", need: 150, metric: "listen" },
    ],
  },
  {
    key: "fruehstueck",
    title: "Frühstück",
    levels: [
      { name: "Kaffeekocher", need: 2, metric: "fruehstueck" },
      { name: "Rührei-Ritter", need: 6, metric: "fruehstueck" },
      { name: "Morgenmuffel-Bezwinger", need: 15, metric: "fruehstueck" },
    ],
  },
  {
    key: "kueche",
    title: "Küchendienst",
    levels: [
      { name: "Tellerwäscher", need: 2, metric: "kueche" },
      { name: "Topfschrubber", need: 6, metric: "kueche" },
      { name: "Küchen-Kapitän", need: 15, metric: "kueche" },
    ],
  },
  {
    key: "beerpong",
    title: "Beerpong",
    levels: [
      { name: "Bierdeckel-Rookie", need: 5, metric: "spiele" },
      { name: "Becherschreck", need: 10, metric: "siege" },
      { name: "Pong-Pate", need: 25, metric: "siege" },
    ],
  },
  {
    key: "reisen",
    title: "Reisen",
    levels: [
      { name: "Frischling", need: 1, metric: "reisen" },
      { name: "Herdentier", need: 5, metric: "reisen" },
      { name: "Leithammel", need: 12, metric: "reisen" },
    ],
  },
  {
    key: "fahrer",
    title: "Fahren",
    levels: [
      { name: "Sonntagsfahrer", need: 1, metric: "fahrer" },
      { name: "Kilometerfresser", need: 4, metric: "fahrer" },
      { name: "Herden-Chauffeur", need: 10, metric: "fahrer" },
    ],
  },
  {
    key: "fotos",
    title: "Fotos",
    levels: [
      { name: "Knipser", need: 10, metric: "fotos" },
      { name: "Paparazzo", need: 50, metric: "fotos" },
      { name: "Hofberichterstatter", need: 200, metric: "fotos" },
    ],
  },
];

const vBadge = v.object({
  key: vBadgeKey,
  // Name of the highest level reached ("Kaffeekocher"), null while none is.
  name: v.union(v.string(), v.null()),
});

/** Counts for every metric, across all trips the user joined (not abgesagt). */
async function countsOf(ctx: QueryCtx, userId: Id<"users">, today: string): Promise<Record<Metric, number>> {
  const c: Record<Metric, number> = { listen: 0, fruehstueck: 0, kueche: 0, spiele: 0, siege: 0, reisen: 0, fahrer: 0, fotos: 0 };
  const memberships = await ctx.db.query("memberships").withIndex("by_userId", (q) => q.eq("userId", userId)).take(100);
  for (const m of memberships) {
    if (m.status === "abgesagt") continue;
    const trip = await ctx.db.get("trips", m.tripId);
    if (trip === null) continue;
    if (trip.endDate < today) c.reisen += 1;

    // Listen: Einkauf items you added or checked, Mitbringliste items you added.
    const groceries = await ctx.db.query("groceryItems").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).take(1000);
    for (const g of groceries) {
      if (g.createdBy === userId) c.listen += 1;
      if (g.done && g.checkedBy === userId) c.listen += 1;
    }
    const bring = await ctx.db.query("bringItems").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).take(1000);
    c.listen += bring.filter((b) => b.createdBy === userId).length;

    // Dienste that are over: Frühstück, or Mittag/Abend (kochen + abwaschen).
    const shifts = await ctx.db
      .query("mealShifts")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", trip._id).eq("userId", userId))
      .take(200);
    for (const s of shifts) {
      const meal = await ctx.db.get("mealSlots", s.mealId);
      if (meal === null || meal.hidden || meal.date >= today) continue;
      if (meal.slot === "fruehstueck") c.fruehstueck += 1;
      else c.kueche += 1;
    }

    // Driven: a car you're the driver of, once the trip has started.
    if (trip.startDate <= today) {
      const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", trip._id)).take(50);
      c.fahrer += cars.filter((car) => car.driverId === userId).length;
    }

    const photos = await ctx.db
      .query("photos")
      .withIndex("by_tripId_and_uploadedBy", (q) => q.eq("tripId", trip._id).eq("uploadedBy", userId))
      .take(1000);
    c.fotos += photos.length;
  }

  // Beerpong: the player(s) linked to this account, across all tournaments.
  const players = await ctx.db.query("beerpongPlayers").withIndex("by_userId", (q) => q.eq("userId", userId)).take(10);
  if (players.length > 0) {
    const ids = new Set<Id<"beerpongPlayers">>(players.map((p) => p._id));
    c.spiele = players.reduce((sum, p) => sum + p.games, 0);
    const tournaments = await ctx.db.query("beerpongTournaments").take(500);
    for (const t of tournaments) {
      const matches: Doc<"beerpongMatches">[] = await ctx.db
        .query("beerpongMatches")
        .withIndex("by_tournamentId", (q) => q.eq("tournamentId", t._id))
        .take(1000);
      for (const match of matches) {
        const winners = match.winner === "A" ? match.teamA : match.teamB;
        if (winners.some((id) => ids.has(id))) c.siege += 1;
      }
    }
  }
  return c;
}

/** All seven badges of the signed-in user. `today` (ISO day, from the client) decides what is "gemacht". */
export const mine = query({
  args: { today: v.string() },
  returns: v.array(vBadge),
  handler: async (ctx, { today }) => {
    const userId = await requireUserId(ctx);
    const counts = await countsOf(ctx, userId, today);
    return BADGES.map((b) => {
      let level = 0;
      while (level < 3 && counts[b.levels[level].metric] >= b.levels[level].need) level += 1;
      return { key: b.key, name: level > 0 ? b.levels[level - 1].name : null };
    });
  },
});
