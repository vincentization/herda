// Web-Push: devices subscribe here for all notifications. E.g. the 20-Uhr Brötchen reminder (convex/pushNode.ts,
// scheduled in convex/crons.ts) asks who still has to say how many Brötchen they want.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireUserId } from "./lib/access";
import { badgeOf } from "./inbox";
import { addDays } from "./lib/needs";
import { dayMeals } from "./roster";

/** The VAPID public key the browser needs to subscribe; null when push is not configured. */
export const publicKey = query({
  args: {},
  returns: v.union(v.string(), v.null()),
  handler: async () => process.env.VAPID_PUBLIC_KEY ?? null,
});

/** Whether this device (by endpoint) is subscribed for the caller. */
export const isSubscribed = query({
  args: { endpoint: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { endpoint }) => {
    const userId = await requireUserId(ctx);
    const sub = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .first();
    return sub?.userId === userId;
  },
});

export const subscribe = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    // One endpoint = one device; whoever signed in last on it gets its notifications.
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .take(10);
    for (const s of existing) await ctx.db.delete("pushSubscriptions", s._id);
    await ctx.db.insert("pushSubscriptions", { userId, ...args });
    return null;
  },
});

export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  returns: v.null(),
  handler: async (ctx, { endpoint }) => {
    const userId = await requireUserId(ctx);
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .take(10);
    for (const s of existing) if (s.userId === userId) await ctx.db.delete("pushSubscriptions", s._id);
    return null;
  },
});

/** Drops a subscription the push service reports as gone (404/410). */
export const removeEndpoint = internalMutation({
  args: { endpoint: v.string() },
  returns: v.null(),
  handler: async (ctx, { endpoint }) => {
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .take(10);
    for (const s of existing) await ctx.db.delete("pushSubscriptions", s._id);
    return null;
  },
});

// `badge`: number for the app icon (open tasks + unread news) at the time of sending.
const vTarget = v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string(), badge: v.optional(v.number()) });

/**
 * Devices to remind: everyone "dabei" in a running trip (Küchendienst on) whose Frühstück
 * tomorrow is served and who hasn't said how many Brötchen they want yet.
 */
export const rollReminderTargets = internalQuery({
  args: { tomorrow: v.string() },
  returns: v.array(vTarget),
  handler: async (ctx, { tomorrow }) => {
    // Trips that have started by tomorrow, newest first; older ones are long over.
    const trips = await ctx.db
      .query("trips")
      .withIndex("by_startDate", (q) => q.lte("startDate", tomorrow))
      .order("desc")
      .take(200);
    const today = addDays(tomorrow, -1);
    const out: Array<{ endpoint: string; p256dh: string; auth: string; badge: number }> = [];
    const seen = new Set<string>();
    for (const trip of trips) {
      if (trip.archived || !trip.modules.roster || trip.endDate < tomorrow) continue;
      const breakfast = (await dayMeals(ctx, trip._id, tomorrow)).some((m) => m.slot === "fruehstueck" && m.planned);
      if (!breakfast) continue;
      const answered = new Set<Id<"users">>(
        (
          await ctx.db
            .query("rollOrders")
            .withIndex("by_tripId_and_date", (q) => q.eq("tripId", trip._id).eq("date", tomorrow))
            .take(200)
        ).map((o) => o.userId),
      );
      const members = await ctx.db
        .query("memberships")
        .withIndex("by_tripId", (q) => q.eq("tripId", trip._id))
        .take(200);
      for (const m of members) {
        if (m.status !== "dabei" || answered.has(m.userId)) continue;
        const badge = await badgeOf(ctx, m.userId, trip._id, today);
        const subs = await ctx.db
          .query("pushSubscriptions")
          .withIndex("by_userId", (q) => q.eq("userId", m.userId))
          .take(10);
        for (const s of subs) {
          if (seen.has(s.endpoint)) continue;
          seen.add(s.endpoint);
          out.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, badge });
        }
      }
    }
    return out;
  },
});

/** All subscribed devices of one user (for Gruscheln). */
export const userTargets = internalQuery({
  args: { userId: v.id("users") },
  returns: v.array(vTarget),
  handler: async (ctx, { userId }) => {
    const subs = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(10);
    return subs.map((s) => ({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }));
  },
});
