import { v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { currentUser, requireUserId } from "./lib/access";
import { mergePlaceholder } from "./lib/placeholders";
import { colorFor, displayName, initialsOf } from "./lib/people";
import { vColor } from "./schema";

const vMethod = v.union(
  v.object({ name: v.literal("emailMagicLink"), profile: v.object({}) }),
  v.object({ name: v.literal("emailPassword"), profile: v.object({}) }),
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
  handler: async (ctx, { method, userId }) => {
    // A password sign-in (or password recovery) proves the account has a password.
    if (method.name === "emailPassword") await ctx.db.patch("users", userId, { hasPassword: true });
    await syncUser(ctx, userId);
    return null;
  },
});

const PASSWORD_MIN_LENGTH = 10;

/**
 * Set a first password for the signed-in user (e.g. after signing in by magic
 * link), so they can sign in with email + password afterwards. Refused once a
 * password exists: changing it goes through auth.changePassword, which checks
 * the current one.
 */
export const setPassword = mutation({
  args: { password: v.string() },
  returns: v.union(
    v.object({ success: v.literal(true) }),
    v.object({
      success: v.literal(false),
      error: v.union(
        v.literal("ALREADY_SET"),
        v.literal("NO_EMAIL"),
        v.literal("PASSWORD_TOO_SHORT"),
        v.literal("PASSWORD_TOO_LONG"),
        v.literal("PASSWORD_HAS_SURROUNDING_WHITESPACE"),
        v.literal("PASSWORD_TOO_COMMON"),
      ),
    }),
  ),
  handler: async (ctx, { password }) => {
    const userId = await requireUserId(ctx);
    const user = await ctx.db.get("users", userId);
    if (!user) throw new Error("User not found");
    if (user.hasPassword) return { success: false as const, error: "ALREADY_SET" as const };
    // Password sign-in looks the account up by verified email, so one is required.
    const email = await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, { userId });
    if (!email) return { success: false as const, error: "NO_EMAIL" as const };
    const result = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId,
      password,
      minimumLength: PASSWORD_MIN_LENGTH,
    });
    if (!result.success) return { success: false as const, error: result.userError.error };
    await ctx.db.patch("users", userId, { hasPassword: true });
    return { success: true as const };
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
    // Take over the stand-in's place (seat, bed, duties …) before anything else.
    if (inv.userId) await mergePlaceholder(ctx, inv.tripId, inv.userId, userId);
    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", inv.tripId).eq("userId", userId))
      .unique();
    if (!existing) {
      await ctx.db.insert("memberships", { tripId: inv.tripId, userId, role: "member", status: "dabei" });
    }
    await ctx.db.patch("invitations", inv._id, { status: "accepted", userId: undefined });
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
      hasPassword: v.boolean(),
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
      hasPassword: user.hasPassword ?? false,
    };
  },
});
