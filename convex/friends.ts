// Extras → Freunde: everyone you have been on a trip with, their profile, and Gruscheln.
// Gruscheln = a friendly poke. The other person sees it in the app (and as a push
// notification if their device is subscribed) until they dismiss it or gruschel back.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireUserId } from "./lib/access";
import { displayName, personOf, vPerson } from "./lib/people";
import { statsOf } from "./profile";

type Ctx = QueryCtx | MutationCtx;
type SharedTrip = { id: Id<"trips">; name: string; startDate: string };

/**
 * Everyone who shared a trip with `userId` (both not abgesagt, invited stand-ins left out),
 * with the trips they shared, newest first.
 */
async function friendsOf(ctx: Ctx, userId: Id<"users">): Promise<Map<Id<"users">, SharedTrip[]>> {
  const mine = await ctx.db.query("memberships").withIndex("by_userId", (q) => q.eq("userId", userId)).take(100);
  const friends = new Map<Id<"users">, SharedTrip[]>();
  for (const m of mine) {
    if (m.status === "abgesagt") continue;
    const trip = await ctx.db.get("trips", m.tripId);
    if (!trip) continue;
    const shared = { id: trip._id, name: trip.name, startDate: trip.startDate };
    const members = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", m.tripId)).take(200);
    for (const other of members) {
      if (other.userId === userId || other.status === "abgesagt") continue;
      const list = friends.get(other.userId) ?? [];
      list.push(shared);
      friends.set(other.userId, list);
    }
  }
  for (const list of friends.values()) list.sort((a, b) => b.startDate.localeCompare(a.startDate));
  return friends;
}

/** The unseen Gruschel from `fromId` to `toId`, if any. */
async function openGruschel(ctx: Ctx, fromId: Id<"users">, toId: Id<"users">) {
  for await (const g of ctx.db
    .query("gruschels")
    .withIndex("by_fromId_and_toId", (q) => q.eq("fromId", fromId).eq("toId", toId))
    .order("desc")) {
    return g.seenAt === undefined ? g : null; // only the newest one can still be open
  }
  return null;
}

const vFriend = v.object({
  person: vPerson,
  fullName: v.string(),
  homeTown: v.union(v.string(), v.null()),
  sharedTrips: v.number(),
  lastTrip: v.string(), // name of the newest shared trip
  gruscheled: v.boolean(), // I gruscheled them and they haven't reacted yet
});

/** Extras → Freunde: everyone you travelled with, most shared trips first. */
export const list = query({
  args: {},
  returns: v.array(vFriend),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const friends = await friendsOf(ctx, userId);
    const out = [];
    for (const [id, trips] of friends) {
      const user = await ctx.db.get("users", id);
      if (!user || user.pending) continue;
      out.push({
        person: personOf(user),
        fullName: displayName(user),
        homeTown: user.homeTown ?? null,
        sharedTrips: trips.length,
        lastTrip: trips[0].name,
        gruscheled: (await openGruschel(ctx, userId, id)) !== null,
      });
    }
    out.sort((a, b) => b.sharedTrips - a.sharedTrips || a.fullName.localeCompare(b.fullName, "de"));
    return out;
  },
});

const nullableString = v.union(v.string(), v.null());

/** Profile of one friend. Null when they aren't (or no longer are) a friend. */
export const profile = query({
  args: { userId: v.id("users") },
  returns: v.union(
    v.null(),
    v.object({
      person: vPerson,
      fullName: v.string(),
      homeTown: nullableString,
      diet: nullableString,
      allergies: v.array(v.string()),
      car: nullableString,
      skills: nullableString,
      snores: v.boolean(),
      stats: v.object({ trips: v.number(), cooked: v.number(), drove: v.number() }),
      sharedTrips: v.array(v.object({ id: v.id("trips"), name: v.string(), startDate: v.string() })),
      gruscheled: v.boolean(),
    }),
  ),
  handler: async (ctx, { userId: friendId }) => {
    const userId = await requireUserId(ctx);
    const trips = (await friendsOf(ctx, userId)).get(friendId);
    const user = trips ? await ctx.db.get("users", friendId) : null;
    if (!trips || !user || user.pending) return null;
    return {
      person: personOf(user),
      fullName: displayName(user),
      homeTown: user.homeTown ?? null,
      diet: user.diet ?? null,
      allergies: user.allergies ?? [],
      car: user.car ?? null,
      skills: user.skills ?? null,
      snores: user.snores ?? false,
      stats: await statsOf(ctx, friendId),
      sharedTrips: trips,
      gruscheled: (await openGruschel(ctx, userId, friendId)) !== null,
    };
  },
});

/** Gruschel a friend. Once per friend until they have seen it. */
export const gruscheln = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId: toId }) => {
    const fromId = await requireUserId(ctx);
    if (toId === fromId) throw new ConvexError("Du kannst dich nicht selbst gruscheln");
    const trips = (await friendsOf(ctx, fromId)).get(toId);
    const to = trips ? await ctx.db.get("users", toId) : null;
    if (!trips || !to || to.pending) throw new ConvexError("Gruscheln geht nur mit Leuten, mit denen du verreist warst");
    if (await openGruschel(ctx, fromId, toId)) throw new ConvexError(`${personOf(to).name} hat dein Gruscheln noch nicht gesehen`);
    // Gruscheln back answers their open Gruschel.
    const theirs = await openGruschel(ctx, toId, fromId);
    if (theirs) await ctx.db.patch("gruschels", theirs._id, { seenAt: Date.now() });
    await ctx.db.insert("gruschels", { fromId, toId });
    const from = await ctx.db.get("users", fromId);
    const name = from ? personOf(from).name : "Jemand";
    await ctx.scheduler.runAfter(0, internal.pushNode.sendToUser, {
      userId: toId,
      title: theirs ? `${name} hat zurückgegruschelt!` : `${name} hat dich gegruschelt!`,
      body: "Schau in der Herda-App vorbei und gruschel zurück.",
      url: `/extras/freunde/${fromId}`,
      tag: `gruschel-${fromId}`,
    });
    return null;
  },
});

/** Unseen Gruschels to me, newest first (shown as a banner in the app). */
export const incoming = query({
  args: {},
  returns: v.array(v.object({ id: v.id("gruschels"), from: vPerson, at: v.number() })),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const open = await ctx.db
      .query("gruschels")
      .withIndex("by_toId_and_seenAt", (q) => q.eq("toId", userId).eq("seenAt", undefined))
      .order("desc")
      .take(20);
    const out = [];
    for (const g of open) {
      const from = await ctx.db.get("users", g.fromId);
      if (from) out.push({ id: g._id, from: personOf(from), at: g._creationTime });
    }
    return out;
  },
});

/** Dismiss a Gruschel I received. */
export const dismiss = mutation({
  args: { id: v.id("gruschels") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const userId = await requireUserId(ctx);
    const g = await ctx.db.get("gruschels", id);
    if (!g || g.toId !== userId) return null;
    if (g.seenAt === undefined) await ctx.db.patch("gruschels", id, { seenAt: Date.now() });
    return null;
  },
});
