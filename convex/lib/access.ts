import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** Signed-in user id, or throws. */
export async function requireUserId(ctx: Ctx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Nicht angemeldet");
  return userId as Id<"users">;
}

/** Signed-in user document, or null when signed out. */
export async function currentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  return await ctx.db.get("users", userId as Id<"users">);
}

export async function getMembership(
  ctx: Ctx,
  tripId: Id<"trips">,
  userId: Id<"users">,
): Promise<Doc<"memberships"> | null> {
  return await ctx.db
    .query("memberships")
    .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
    .unique();
}

/** Caller must be a member of the trip. Returns ids + docs. */
export async function requireMember(ctx: Ctx, tripId: Id<"trips">) {
  const userId = await requireUserId(ctx);
  const trip = await ctx.db.get("trips", tripId);
  if (trip === null) throw new ConvexError("Reise nicht gefunden");
  const membership = await getMembership(ctx, tripId, userId);
  if (membership === null) throw new ConvexError("Du bist nicht Teil dieser Reise");
  return { userId, trip, membership };
}

/** Caller must be a member and the trip must not be archived (lists are read-only for past trips). */
export async function requireWritableMember(ctx: Ctx, tripId: Id<"trips">) {
  const m = await requireMember(ctx, tripId);
  if (m.trip.archived) throw new ConvexError("Frühere Reise. Listen sind nur lesbar.");
  return m;
}

/** Caller must be in the trip's Orga-Team. */
export async function requireOrga(ctx: Ctx, tripId: Id<"trips">) {
  const m = await requireMember(ctx, tripId);
  if (m.membership.role !== "orga") throw new ConvexError("Nur für das Orga-Team");
  return m;
}
