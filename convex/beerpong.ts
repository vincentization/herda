// Beerpong: tournaments, optionally assigned to a trip (its Mitreisende are then
// offered as players). No fixed schedule: during an
// open tournament anyone logs single results (who played, who won, how many
// cups the winners had left). Ending the tournament crowns the leader;
// everyone tied at the top wins together.
// Players are a global name list, reusable across tournaments; a player picked
// as a Mitreisender is linked to that account (userId) so it is found again.
import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getMembership, requireUserId } from "./lib/access";
import { colorFor, displayName, initialsOf } from "./lib/people";
import { vColor } from "./schema";

const CUPS = 6; // always 6 cups per side
const MAX_PLAYERS = 500;
const MAX_TOURNAMENTS = 100;
const MAX_MATCHES = 2000;
const MAX_NAME = 40;
const ELO_START = 1000;
const ELO_K = 32;
/** Players below this many games rank behind everyone who reached it. */
const MIN_GAMES = 3;

const vSide = v.union(v.literal("A"), v.literal("B"));
type Side = Infer<typeof vSide>;

const vPlayer = v.object({
  id: v.id("beerpongPlayers"),
  name: v.string(),
  initials: v.string(),
  color: vColor,
});
type Player = Infer<typeof vPlayer>;

const vMatch = v.object({
  id: v.id("beerpongMatches"),
  teamA: v.array(vPlayer),
  teamB: v.array(vPlayer),
  winner: vSide,
  cupsLeft: v.number(),
  createdAt: v.number(),
});

const vRow = v.object({
  player: vPlayer,
  games: v.number(),
  wins: v.number(),
  losses: v.number(),
  cupDiff: v.number(),
  rating: v.number(),
  qualified: v.boolean(), // reached MIN_GAMES
});
type Row = Infer<typeof vRow>;

const vTournamentInfo = v.object({
  id: v.id("beerpongTournaments"),
  name: v.string(),
  status: v.union(v.literal("open"), v.literal("done")),
  createdAt: v.number(),
  trip: v.union(v.object({ id: v.id("trips"), name: v.string() }), v.null()),
  endedAt: v.union(v.number(), v.null()),
  champions: v.array(vPlayer), // several when tied at the top
  matches: v.number(),
});

// ---------------------------------------------------------------- helpers

type Ctx = QueryCtx | MutationCtx;

function cleanName(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) throw new ConvexError("Name fehlt");
  if (t.length > MAX_NAME) throw new ConvexError("Name ist zu lang");
  return t;
}

function playerView(p: Doc<"beerpongPlayers">): Player {
  return { id: p._id, name: p.name, initials: initialsOf(p.name), color: colorFor(p._id) };
}

async function playersByIds(ctx: Ctx, ids: Id<"beerpongPlayers">[]): Promise<Map<string, Player>> {
  const map = new Map<string, Player>();
  for (const id of new Set(ids)) {
    const p = await ctx.db.get("beerpongPlayers", id);
    map.set(id, p ? playerView(p) : { id, name: "Gelöscht", initials: "?", color: colorFor(id) });
  }
  return map;
}

async function matchesOf(ctx: Ctx, tournamentId: Id<"beerpongTournaments">) {
  // Index order = creation order, which the rating calculation relies on.
  return await ctx.db
    .query("beerpongMatches")
    .withIndex("by_tournamentId", (q) => q.eq("tournamentId", tournamentId))
    .take(MAX_MATCHES);
}

async function openTournamentDoc(ctx: Ctx) {
  return await ctx.db
    .query("beerpongTournaments")
    .withIndex("by_status", (q) => q.eq("status", "open"))
    .first();
}

/**
 * Standings of one tournament: Elo (teams count with their average rating),
 * wins, losses and cup difference. Players with at least MIN_GAMES rank first.
 */
function standings(matches: Doc<"beerpongMatches">[], players: Map<string, Player>): Row[] {
  const rating = new Map<string, number>();
  const acc = new Map<string, { games: number; wins: number; cupDiff: number }>();
  for (const m of matches) {
    const avg = (team: Id<"beerpongPlayers">[]) => team.reduce((s, id) => s + (rating.get(id) ?? ELO_START), 0) / team.length;
    const expA = 1 / (1 + Math.pow(10, (avg(m.teamB) - avg(m.teamA)) / 400));
    const changeA = ELO_K * ((m.winner === "A" ? 1 : 0) - expA);
    const apply = (team: Id<"beerpongPlayers">[], side: Side) => {
      const won = m.winner === side;
      for (const id of team) {
        rating.set(id, (rating.get(id) ?? ELO_START) + (side === "A" ? changeA : -changeA));
        const a = acc.get(id) ?? { games: 0, wins: 0, cupDiff: 0 };
        a.games++;
        if (won) a.wins++;
        a.cupDiff += won ? m.cupsLeft : -m.cupsLeft;
        acc.set(id, a);
      }
    };
    apply(m.teamA, "A");
    apply(m.teamB, "B");
  }
  const rows: Row[] = [...acc.entries()].map(([id, a]) => ({
    player: players.get(id)!,
    games: a.games,
    wins: a.wins,
    losses: a.games - a.wins,
    cupDiff: a.cupDiff,
    rating: Math.round(rating.get(id) ?? ELO_START),
    qualified: a.games >= MIN_GAMES,
  }));
  rows.sort(
    (x, y) =>
      Number(y.qualified) - Number(x.qualified) ||
      y.rating - x.rating ||
      y.wins - x.wins ||
      y.cupDiff - x.cupDiff ||
      x.player.name.localeCompare(y.player.name, "de"),
  );
  return rows;
}

/** A highlight of a finished round: who, and the number that earned it. */
const vStat = v.union(v.null(), v.object({ players: v.array(vPlayer), value: v.number() }));
const vStats = v.object({
  matches: v.number(),
  players: v.number(),
  mostGames: vStat, // Dauerbrenner
  longestStreak: vStat, // most wins in a row
  bestDuo: vStat, // pair with most wins together (2v2)
  clearestWin: vStat, // winners of the game with most cups left
  shutouts: v.number(), // 6:0 wins
});

function statsOf(matches: Doc<"beerpongMatches">[], players: Map<string, Player>): Infer<typeof vStats> {
  const best = (m: Map<string, number>, ids: (key: string) => string[], uniqueOnly = false) => {
    let value = 0;
    for (const n of m.values()) value = Math.max(value, n);
    if (value === 0) return null;
    const keys = [...m.entries()].filter(([, n]) => n === value).map(([k]) => k);
    if (uniqueOnly && keys.length > 1) return null;
    return { players: [...new Set(keys.flatMap(ids))].map((id) => players.get(id)!), value };
  };
  const games = new Map<string, number>();
  const streak = new Map<string, number>();
  const bestStreak = new Map<string, number>();
  const duos = new Map<string, number>();
  for (const m of matches) {
    for (const side of ["A", "B"] as const) {
      const team = side === "A" ? m.teamA : m.teamB;
      const won = m.winner === side;
      for (const id of team) {
        games.set(id, (games.get(id) ?? 0) + 1);
        const cur = won ? (streak.get(id) ?? 0) + 1 : 0;
        streak.set(id, cur);
        bestStreak.set(id, Math.max(bestStreak.get(id) ?? 0, cur));
      }
      if (won && team.length === 2) {
        const key = [...team].sort().join("|");
        duos.set(key, (duos.get(key) ?? 0) + 1);
      }
    }
  }
  let clearest: Doc<"beerpongMatches"> | null = null;
  for (const m of matches) if (!clearest || m.cupsLeft > clearest.cupsLeft) clearest = m;
  return {
    matches: matches.length,
    players: games.size,
    mostGames: best(games, (k) => [k]),
    longestStreak: best(bestStreak, (k) => [k]),
    bestDuo: best(duos, (k) => k.split("|"), true), // only a clear best pair; tied pairs would blur into one name list
    clearestWin: clearest
      ? { players: (clearest.winner === "A" ? clearest.teamA : clearest.teamB).map((id) => players.get(id)!), value: clearest.cupsLeft }
      : null,
    shutouts: matches.filter((m) => m.cupsLeft === CUPS).length,
  };
}

/** Everyone tied with the leader (same qualification, rating, wins and cup difference). */
function leadersOf(rows: Row[]): Row[] {
  const top = rows[0];
  if (!top) return [];
  return rows.filter(
    (r) => r.qualified === top.qualified && r.rating === top.rating && r.wins === top.wins && r.cupDiff === top.cupDiff,
  );
}

async function infoOf(ctx: Ctx, t: Doc<"beerpongTournaments">, matchCount: number) {
  const ids = t.championIds ?? (t.championId ? [t.championId] : []);
  const players = await playersByIds(ctx, ids);
  const champions = ids.map((id) => players.get(id)!);
  const trip = t.tripId ? await ctx.db.get("trips", t.tripId) : null;
  return {
    id: t._id,
    name: t.name,
    status: t.status,
    createdAt: t._creationTime,
    trip: trip ? { id: trip._id, name: trip.name } : null,
    endedAt: t.endedAt ?? null,
    champions,
    matches: matchCount,
  };
}

async function getTournament(ctx: MutationCtx, id: Id<"beerpongTournaments">) {
  const t = await ctx.db.get("beerpongTournaments", id);
  if (t === null) throw new ConvexError("Turnier nicht gefunden");
  return t;
}

/** Members of a trip who have not cancelled; empty unless the caller is a member too. */
async function tripMembersOf(ctx: Ctx, tripId: Id<"trips">, viewer: Id<"users">) {
  if ((await getMembership(ctx, tripId, viewer)) === null) return [];
  const members = await ctx.db
    .query("memberships")
    .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
    .take(200);
  const out = [];
  for (const m of members) {
    if (m.status === "abgesagt") continue;
    const u = await ctx.db.get("users", m.userId);
    if (u === null) continue;
    const linked = await ctx.db
      .query("beerpongPlayers")
      .withIndex("by_userId", (q) => q.eq("userId", u._id))
      .first();
    const full = displayName(u);
    out.push({
      userId: u._id,
      name: linked?.name ?? full.split(/\s+/)[0],
      initials: initialsOf(full),
      color: u.color ?? colorFor(u._id),
      player: linked ? playerView(linked) : null,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "de"));
}

// ---------------------------------------------------------------- players

export const players = query({
  args: {},
  returns: v.array(v.object({ player: vPlayer, games: v.number() })),
  handler: async (ctx) => {
    await requireUserId(ctx);
    const docs = await ctx.db.query("beerpongPlayers").withIndex("by_nameKey").take(MAX_PLAYERS);
    return docs.map((p) => ({ player: playerView(p), games: p.games }));
  },
});

export const addPlayer = mutation({
  args: { name: v.string() },
  returns: v.id("beerpongPlayers"),
  handler: async (ctx, { name }) => {
    const userId = await requireUserId(ctx);
    const clean = cleanName(name);
    const nameKey = clean.toLowerCase();
    const dup = await ctx.db
      .query("beerpongPlayers")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", nameKey))
      .first();
    if (dup) return dup._id; // same name or double tap: reuse
    return await ctx.db.insert("beerpongPlayers", { name: clean, nameKey, games: 0, createdBy: userId });
  },
});

/**
 * The player for a Mitreisender of the tournament's trip: their linked player,
 * else an unlinked player with their first name (from earlier rounds), else a new one.
 */
export const playerForMember = mutation({
  args: { tournamentId: v.id("beerpongTournaments"), userId: v.id("users") },
  returns: v.id("beerpongPlayers"),
  handler: async (ctx, { tournamentId, userId: memberId }) => {
    const userId = await requireUserId(ctx);
    const t = await getTournament(ctx, tournamentId);
    if (!t.tripId) throw new ConvexError("Turnier gehört zu keiner Reise");
    if ((await getMembership(ctx, t.tripId, userId)) === null) throw new ConvexError("Du bist nicht Teil dieser Reise");
    const membership = await getMembership(ctx, t.tripId, memberId);
    const user = await ctx.db.get("users", memberId);
    if (membership === null || user === null) throw new ConvexError("Nicht Teil dieser Reise");

    const linked = await ctx.db
      .query("beerpongPlayers")
      .withIndex("by_userId", (q) => q.eq("userId", memberId))
      .first();
    if (linked) return linked._id;

    const full = cleanName(displayName(user).slice(0, MAX_NAME));
    const candidates = [full.split(" ")[0], full];
    for (let i = 2; i < 10; i++) candidates.push(`${full} ${i}`);
    for (const name of candidates) {
      const nameKey = name.toLowerCase();
      const dup = await ctx.db
        .query("beerpongPlayers")
        .withIndex("by_nameKey", (q) => q.eq("nameKey", nameKey))
        .first();
      if (dup === null) {
        return await ctx.db.insert("beerpongPlayers", { name, nameKey, games: 0, createdBy: userId, userId: memberId });
      }
      if (dup.userId === undefined) {
        // Same name played before without an account: that was them.
        await ctx.db.patch("beerpongPlayers", dup._id, { userId: memberId });
        return dup._id;
      }
    }
    throw new ConvexError("Kein freier Name für diesen Spieler");
  },
});

export const renamePlayer = mutation({
  args: { playerId: v.id("beerpongPlayers"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { playerId, name }) => {
    await requireUserId(ctx);
    const clean = cleanName(name);
    const nameKey = clean.toLowerCase();
    const dup = await ctx.db
      .query("beerpongPlayers")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", nameKey))
      .first();
    if (dup && dup._id !== playerId) throw new ConvexError("Diesen Namen gibt es schon");
    await ctx.db.patch("beerpongPlayers", playerId, { name: clean, nameKey });
    return null;
  },
});

export const removePlayer = mutation({
  args: { playerId: v.id("beerpongPlayers") },
  returns: v.null(),
  handler: async (ctx, { playerId }) => {
    await requireUserId(ctx);
    const p = await ctx.db.get("beerpongPlayers", playerId);
    if (p === null) return null;
    if (p.games > 0) throw new ConvexError("Spieler hat schon gespielt und kann nicht entfernt werden");
    await ctx.db.delete("beerpongPlayers", playerId);
    return null;
  },
});

// ---------------------------------------------------------------- tournaments

export const overview = query({
  args: {},
  returns: v.object({
    open: v.union(v.object({ info: vTournamentInfo, top: v.array(vRow) }), v.null()),
    past: v.array(vTournamentInfo),
  }),
  handler: async (ctx) => {
    await requireUserId(ctx);
    const openDoc = await openTournamentDoc(ctx);
    let open = null;
    if (openDoc) {
      const matches = await matchesOf(ctx, openDoc._id);
      const players = await playersByIds(ctx, matches.flatMap((m) => [...m.teamA, ...m.teamB]));
      open = { info: await infoOf(ctx, openDoc, matches.length), top: standings(matches, players).slice(0, 3) };
    }
    const doneDocs = await ctx.db
      .query("beerpongTournaments")
      .withIndex("by_status", (q) => q.eq("status", "done"))
      .order("desc")
      .take(MAX_TOURNAMENTS);
    const past = [];
    for (const t of doneDocs) past.push(await infoOf(ctx, t, (await matchesOf(ctx, t._id)).length));
    past.sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt));
    return { open, past };
  },
});

export const tournament = query({
  args: { tournamentId: v.string() }, // from the URL; unknown ids → null
  returns: v.union(
    v.null(),
    v.object({
      info: vTournamentInfo,
      rows: v.array(vRow),
      matches: v.array(vMatch),
      minGames: v.number(),
      stats: v.union(vStats, v.null()), // only for finished tournaments
      // Mitreisende of the assigned trip (only shown to its members), with
      // their linked player if they have one already.
      tripMembers: v.array(
        v.object({
          userId: v.id("users"),
          name: v.string(),
          initials: v.string(),
          color: vColor,
          player: v.union(vPlayer, v.null()),
        }),
      ),
    }),
  ),
  handler: async (ctx, { tournamentId }) => {
    const userId = await requireUserId(ctx);
    const id = ctx.db.normalizeId("beerpongTournaments", tournamentId);
    const t = id ? await ctx.db.get("beerpongTournaments", id) : null;
    if (t === null) return null;
    const docs = await matchesOf(ctx, t._id);
    const players = await playersByIds(ctx, docs.flatMap((m) => [...m.teamA, ...m.teamB]));
    const pick = (pid: Id<"beerpongPlayers">) => players.get(pid)!;
    return {
      info: await infoOf(ctx, t, docs.length),
      rows: standings(docs, players),
      matches: docs
        .map((m) => ({
          id: m._id,
          teamA: m.teamA.map(pick),
          teamB: m.teamB.map(pick),
          winner: m.winner,
          cupsLeft: m.cupsLeft,
          createdAt: m._creationTime,
        }))
        .reverse(), // newest first
      minGames: MIN_GAMES,
      stats: t.status === "done" ? statsOf(docs, players) : null,
      tripMembers: t.tripId ? await tripMembersOf(ctx, t.tripId, userId) : [],
    };
  },
});

export const startTournament = mutation({
  args: { name: v.string(), tripId: v.optional(v.id("trips")) },
  returns: v.id("beerpongTournaments"),
  handler: async (ctx, { name, tripId }) => {
    const userId = await requireUserId(ctx);
    if (tripId && (await getMembership(ctx, tripId, userId)) === null) {
      throw new ConvexError("Du bist nicht Teil dieser Reise");
    }
    const open = await openTournamentDoc(ctx);
    if (open) {
      // Double tap: the tournament just started is the same one.
      if (open.name === name.trim() && Date.now() - open._creationTime < 10_000) return open._id;
      throw new ConvexError("Es läuft schon ein Turnier. Beende es zuerst.");
    }
    return await ctx.db.insert("beerpongTournaments", { name: cleanName(name), status: "open", createdBy: userId, tripId });
  },
});

export const endTournament = mutation({
  args: { tournamentId: v.id("beerpongTournaments") },
  returns: v.null(),
  handler: async (ctx, { tournamentId }) => {
    await requireUserId(ctx);
    const t = await getTournament(ctx, tournamentId);
    if (t.status === "done") return null;
    const matches = await matchesOf(ctx, tournamentId);
    if (matches.length === 0) throw new ConvexError("Noch kein Ergebnis eingetragen");
    const players = await playersByIds(ctx, matches.flatMap((m) => [...m.teamA, ...m.teamB]));
    const leaders = leadersOf(standings(matches, players));
    await ctx.db.patch("beerpongTournaments", tournamentId, {
      status: "done",
      endedAt: Date.now(),
      championIds: leaders.map((r) => r.player.id),
      championId: undefined,
    });
    return null;
  },
});

export const reopenTournament = mutation({
  args: { tournamentId: v.id("beerpongTournaments") },
  returns: v.null(),
  handler: async (ctx, { tournamentId }) => {
    await requireUserId(ctx);
    const t = await getTournament(ctx, tournamentId);
    if (t.status === "open") return null;
    if (await openTournamentDoc(ctx)) throw new ConvexError("Es läuft schon ein anderes Turnier");
    await ctx.db.patch("beerpongTournaments", tournamentId, {
      status: "open",
      endedAt: undefined,
      championIds: undefined,
      championId: undefined,
    });
    return null;
  },
});

/** Deletes a tournament that has no results yet (started by mistake). */
export const removeTournament = mutation({
  args: { tournamentId: v.id("beerpongTournaments") },
  returns: v.null(),
  handler: async (ctx, { tournamentId }) => {
    await requireUserId(ctx);
    const t = await ctx.db.get("beerpongTournaments", tournamentId);
    if (t === null) return null;
    if ((await matchesOf(ctx, tournamentId)).length > 0) {
      throw new ConvexError("Turnier hat schon Ergebnisse und kann nicht gelöscht werden");
    }
    await ctx.db.delete("beerpongTournaments", tournamentId);
    return null;
  },
});

// ---------------------------------------------------------------- results

const vResult = {
  teamA: v.array(v.id("beerpongPlayers")),
  teamB: v.array(v.id("beerpongPlayers")),
  winner: vSide,
  cupsLeft: v.number(),
};

/** Checks teams and score of a result; returns the player docs (teamA then teamB). */
async function checkResult(
  ctx: MutationCtx,
  r: { teamA: Id<"beerpongPlayers">[]; teamB: Id<"beerpongPlayers">[]; cupsLeft: number },
) {
  const size = r.teamA.length;
  if ((size !== 1 && size !== 2) || r.teamB.length !== size) {
    throw new ConvexError("Wähle 1 gegen 1 oder 2 gegen 2 Spieler");
  }
  const all = [...r.teamA, ...r.teamB];
  if (new Set(all).size !== all.length) throw new ConvexError("Jeder Spieler darf nur einmal mitspielen");
  if (!Number.isInteger(r.cupsLeft) || r.cupsLeft < 1 || r.cupsLeft > CUPS) {
    throw new ConvexError(`Die Sieger haben 1 bis ${CUPS} Becher übrig`);
  }
  const docs = [];
  for (const id of all) {
    const p = await ctx.db.get("beerpongPlayers", id);
    if (p === null) throw new ConvexError("Spieler nicht gefunden");
    docs.push(p);
  }
  return docs;
}

export const addMatch = mutation({
  args: { tournamentId: v.id("beerpongTournaments"), ...vResult },
  returns: v.id("beerpongMatches"),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const t = await getTournament(ctx, args.tournamentId);
    if (t.status !== "open") throw new ConvexError("Turnier ist schon beendet");
    const docs = await checkResult(ctx, args);

    // Double-tap guard: identical result saved seconds ago → reuse.
    const last = await ctx.db
      .query("beerpongMatches")
      .withIndex("by_tournamentId", (q) => q.eq("tournamentId", args.tournamentId))
      .order("desc")
      .first();
    if (
      last &&
      Date.now() - last._creationTime < 10_000 &&
      last.teamA.join() === args.teamA.join() &&
      last.teamB.join() === args.teamB.join() &&
      last.winner === args.winner &&
      last.cupsLeft === args.cupsLeft
    ) {
      return last._id;
    }

    const matchId = await ctx.db.insert("beerpongMatches", {
      tournamentId: args.tournamentId,
      teamA: args.teamA,
      teamB: args.teamB,
      winner: args.winner,
      cupsLeft: args.cupsLeft,
      createdBy: userId,
    });
    for (const p of docs) await ctx.db.patch("beerpongPlayers", p._id, { games: p.games + 1 });
    return matchId;
  },
});

/** Anyone signed in may correct a result while the tournament is open. */
export const updateMatch = mutation({
  args: { matchId: v.id("beerpongMatches"), ...vResult },
  returns: v.null(),
  handler: async (ctx, { matchId, ...result }) => {
    await requireUserId(ctx);
    const m = await ctx.db.get("beerpongMatches", matchId);
    if (m === null) throw new ConvexError("Ergebnis nicht gefunden");
    const t = await getTournament(ctx, m.tournamentId);
    if (t.status !== "open") throw new ConvexError("Turnier ist beendet. Öffne es wieder, um Ergebnisse zu ändern.");
    await checkResult(ctx, result);
    // Keep the per-player game counters right when the line-up changes.
    const before = new Set<Id<"beerpongPlayers">>([...m.teamA, ...m.teamB]);
    const after = new Set<Id<"beerpongPlayers">>([...result.teamA, ...result.teamB]);
    for (const id of before) {
      if (after.has(id)) continue;
      const p = await ctx.db.get("beerpongPlayers", id);
      if (p) await ctx.db.patch("beerpongPlayers", id, { games: Math.max(0, p.games - 1) });
    }
    for (const id of after) {
      if (before.has(id)) continue;
      const p = await ctx.db.get("beerpongPlayers", id);
      if (p) await ctx.db.patch("beerpongPlayers", id, { games: p.games + 1 });
    }
    await ctx.db.patch("beerpongMatches", matchId, result);
    return null;
  },
});

export const removeMatch = mutation({
  args: { matchId: v.id("beerpongMatches") },
  returns: v.null(),
  handler: async (ctx, { matchId }) => {
    await requireUserId(ctx);
    const m = await ctx.db.get("beerpongMatches", matchId);
    if (m === null) return null;
    const t = await getTournament(ctx, m.tournamentId);
    if (t.status !== "open") throw new ConvexError("Turnier ist schon beendet");
    for (const id of [...m.teamA, ...m.teamB]) {
      const p = await ctx.db.get("beerpongPlayers", id);
      if (p) await ctx.db.patch("beerpongPlayers", id, { games: Math.max(0, p.games - 1) });
    }
    await ctx.db.delete("beerpongMatches", matchId);
    return null;
  },
});
