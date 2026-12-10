import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { currentUser, getMembership, requireUserId } from "./lib/access";
import { vModulesOut } from "./schema";

const vTripSummary = v.object({
  id: v.id("trips"),
  name: v.string(),
  short: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  joinCode: v.string(),
  splidUrl: v.union(v.string(), v.null()),
  archived: v.boolean(),
  modules: vModulesOut,
  stayName: v.union(v.string(), v.null()),
  role: v.union(v.literal("orga"), v.literal("member")),
});

/**
 * The signed-in user's active trip (falls back to their soonest non-archived trip),
 * with their role. null when signed out or not in any trip.
 */
export const active = query({
  args: {},
  returns: v.union(v.null(), vTripSummary),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    let tripId = user.activeTripId;
    let membership = tripId ? await getMembership(ctx, tripId, user._id) : null;
    if (!membership) {
      const mine = await ctx.db.query("memberships").withIndex("by_userId", (q) => q.eq("userId", user._id)).take(100);
      const trips = [];
      for (const m of mine) {
        const t = await ctx.db.get("trips", m.tripId);
        if (t) trips.push({ t, m });
      }
      trips.sort((a, b) => Number(a.t.archived) - Number(b.t.archived) || a.t.startDate.localeCompare(b.t.startDate));
      if (trips.length === 0) return null;
      tripId = trips[0].t._id;
      membership = trips[0].m;
    }
    const trip = await ctx.db.get("trips", tripId!);
    if (!trip) return null;
    return {
      id: trip._id,
      name: trip.name,
      short: trip.short,
      startDate: trip.startDate,
      endDate: trip.endDate,
      joinCode: trip.joinCode,
      splidUrl: trip.splidUrl ?? null,
      archived: trip.archived,
      modules: { ...trip.modules, gallery: trip.modules.gallery ?? true },
      stayName: trip.stay?.name ?? null,
      role: membership.role,
    };
  },
});

/** All trips the user belongs to (for the trip switcher and "Frühere Reisen"). */
export const mine = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("trips"),
      name: v.string(),
      short: v.string(),
      startDate: v.string(),
      endDate: v.string(),
      archived: v.boolean(),
      people: v.number(), // members with status "dabei"
      role: v.union(v.literal("orga"), v.literal("member")),
    }),
  ),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const mine = await ctx.db.query("memberships").withIndex("by_userId", (q) => q.eq("userId", user._id)).take(100);
    const out = [];
    for (const m of mine) {
      const t = await ctx.db.get("trips", m.tripId);
      if (!t) continue;
      const members = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", t._id)).take(200);
      out.push({
        id: t._id,
        name: t.name,
        short: t.short,
        startDate: t.startDate,
        endDate: t.endDate,
        archived: t.archived,
        people: members.filter((x) => x.status === "dabei").length,
        role: m.role,
      });
    }
    return out.sort((a, b) => a.startDate.localeCompare(b.startDate));
  },
});

/** Switch the active trip ("Reise wechseln" / "Als aktive Reise wählen"). */
export const setActive = mutation({
  args: { tripId: v.id("trips") },
  returns: v.null(),
  handler: async (ctx, { tripId }) => {
    const userId = await requireUserId(ctx);
    const m = await getMembership(ctx, tripId, userId);
    if (!m) throw new Error("Du bist nicht Teil dieser Reise");
    await ctx.db.patch("users", userId, { activeTripId: tripId });
    return null;
  },
});
