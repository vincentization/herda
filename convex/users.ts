import { v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { currentUser, requireUserId } from "./lib/access";
import { colorFor, displayName, initialsOf } from "./lib/people";
import { vColor } from "./schema";

const vMethod = v.union(
  v.object({ name: v.literal("emailMagicLink"), profile: v.object({}) }),
  v.object({ name: v.literal("usernamePassword"), profile: v.object({}) }),
);

/** Called by Convex Auth when a new account (email or username) signs in for the first time. */
export const createUser = internalMutation({
  args: { method: vMethod },
  returns: v.id("users"),
  handler: async (ctx) => {
    const id = await ctx.db.insert("users", {});
    await ctx.db.patch("users", id, { color: colorFor(id) });
    return id;
  },
});

/** Runs on every sign-in. */
export const onSignIn = internalMutation({
  args: { method: vMethod, userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await syncUser(ctx, userId);
    return null;
  },
});

/**
 * Mirror the verified email onto the user and accept pending email invitations
 * for it (creates memberships, sets the active trip). Idempotent.
 */
async function syncUser(ctx: MutationCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  if (!user) return;
  const email = await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, { userId });
  if (email && email.toLowerCase() !== user.email) {
    await ctx.db.patch("users", userId, { email: email.toLowerCase() });
  }
  const address = (email ?? user.email)?.toLowerCase();
  if (!address) return;
  const pending = await ctx.db
    .query("invitations")
    .withIndex("by_email_and_status", (q) => q.eq("email", address).eq("status", "pending"))
    .take(50);
  let activeTripId = user.activeTripId;
  for (const inv of pending) {
    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", inv.tripId).eq("userId", userId))
      .unique();
    if (!existing) {
      await ctx.db.insert("memberships", { tripId: inv.tripId, userId, role: "member", status: "dabei" });
    }
    await ctx.db.patch("invitations", inv._id, { status: "accepted" });
    activeTripId = activeTripId ?? inv.tripId;
  }
  if (activeTripId !== user.activeTripId) await ctx.db.patch("users", userId, { activeTripId });
}

/** Client calls this once after sign-in (covers the first sign-in, where the email is recorded after createUser). */
export const ensure = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    await syncUser(ctx, userId);
    return null;
  },
});

/** The signed-in user, or null. `needsOnboarding` is true until a name is set. */
export const me = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("users"),
      email: v.union(v.string(), v.null()),
      name: v.string(),
      fullName: v.union(v.string(), v.null()),
      initials: v.string(),
      color: vColor,
      activeTripId: v.union(v.id("trips"), v.null()),
      needsOnboarding: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const full = displayName(user);
    return {
      id: user._id,
      email: user.email ?? null,
      name: full.split(/\s+/)[0],
      fullName: user.name ?? null,
      initials: initialsOf(full),
      color: user.color ?? colorFor(user._id),
      activeTripId: user.activeTripId ?? null,
      needsOnboarding: !user.name,
    };
  },
});
