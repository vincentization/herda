// Neuigkeiten (bell top right on the Übersicht): "Braucht dich" tasks of the active trip plus
// news (for now: Gruscheln). The bell and the app icon badge show tasks + unread news.
// No notifications of their own: everything is derived from existing data.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { getMembership, requireUserId } from "./lib/access";
import { NO_NEEDS, needsCount, needsOf, type Needs } from "./lib/needs";
import { personOf, vPerson } from "./lib/people";

const NEWS_LIMIT = 30;

const vNeeds = v.object({
  bed: v.boolean(),
  openGroupItem: v.union(v.string(), v.null()),
  rollsFor: v.union(v.string(), v.null()),
});

/** Tasks of `userId` in `tripId` (none when the trip is missing or they are not a member). */
async function tasksOf(ctx: QueryCtx, userId: Id<"users">, tripId: Id<"trips"> | undefined, today: string): Promise<Needs> {
  if (!tripId) return NO_NEEDS;
  const trip = await ctx.db.get("trips", tripId);
  if (!trip || !(await getMembership(ctx, tripId, userId))) return NO_NEEDS;
  return await needsOf(ctx, trip, userId, today);
}

async function unreadGruschels(ctx: QueryCtx, userId: Id<"users">): Promise<number> {
  const open = await ctx.db
    .query("gruschels")
    .withIndex("by_toId_and_seenAt", (q) => q.eq("toId", userId).eq("seenAt", undefined))
    .take(100);
  return open.length;
}

/** Number on the bell and the app badge: open tasks + unread news. */
export async function badgeOf(ctx: QueryCtx, userId: Id<"users">, tripId: Id<"trips"> | undefined, today: string): Promise<number> {
  return needsCount(await tasksOf(ctx, userId, tripId, today)) + (await unreadGruschels(ctx, userId));
}

/** The bell's number. `today` is the client's ISO date (queries must not read the clock). */
export const count = query({
  args: { tripId: v.optional(v.id("trips")), today: v.string() },
  returns: v.number(),
  handler: async (ctx, { tripId, today }) => {
    const userId = await requireUserId(ctx);
    return await badgeOf(ctx, userId, tripId, today);
  },
});

/** Neuigkeiten: tasks of the trip + Gruscheln received (newest first, read ones included). */
export const list = query({
  args: { tripId: v.optional(v.id("trips")), today: v.string() },
  returns: v.object({
    needs: vNeeds,
    news: v.array(
      v.object({
        id: v.id("gruschels"),
        kind: v.literal("gruschel"),
        from: vPerson,
        at: v.number(),
        unread: v.boolean(),
      }),
    ),
  }),
  handler: async (ctx, { tripId, today }) => {
    const userId = await requireUserId(ctx);
    const needs = await tasksOf(ctx, userId, tripId, today);
    const received = await ctx.db
      .query("gruschels")
      .withIndex("by_toId_and_seenAt", (q) => q.eq("toId", userId))
      .take(200);
    received.sort((a, b) => b._creationTime - a._creationTime);
    const news = [];
    for (const g of received.slice(0, NEWS_LIMIT)) {
      const from = await ctx.db.get("users", g.fromId);
      if (from) news.push({ id: g._id, kind: "gruschel" as const, from: personOf(from), at: g._creationTime, unread: g.seenAt === undefined });
    }
    return { needs, news };
  },
});

/** "Alle gelesen": marks every unread news item as seen. Tasks stay until they are done. */
export const markAllRead = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const open = await ctx.db
      .query("gruschels")
      .withIndex("by_toId_and_seenAt", (q) => q.eq("toId", userId).eq("seenAt", undefined))
      .take(200);
    const now = Date.now();
    for (const g of open) await ctx.db.patch("gruschels", g._id, { seenAt: now });
    return null;
  },
});

/** App badge for a push to `userId` (their active trip). */
export const badgeFor = internalQuery({
  args: { userId: v.id("users"), today: v.string() },
  returns: v.number(),
  handler: async (ctx, { userId, today }) => {
    const user = await ctx.db.get("users", userId);
    return await badgeOf(ctx, userId, user?.activeTripId, today);
  },
});
