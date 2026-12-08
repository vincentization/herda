import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

const MAX_NAME = 120;

function clean(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) throw new ConvexError("Bitte einen Namen eingeben");
  if (t.length > MAX_NAME) throw new ConvexError("Der Name ist zu lang");
  return t;
}

async function writableItem(ctx: MutationCtx, itemId: Id<"packingItems">) {
  const item = await ctx.db.get("packingItems", itemId);
  if (item === null) throw new ConvexError("Eintrag nicht gefunden");
  const { userId } = await requireWritableMember(ctx, item.tripId);
  return { item, userId };
}

/** "Deine Tasche" (caller's personal items) and "Bringt jemand mit" (group items). */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    mine: v.array(v.object({ id: v.id("packingItems"), name: v.string(), done: v.boolean() })),
    group: v.array(
      v.object({
        id: v.id("packingItems"),
        name: v.string(),
        claimedBy: v.union(vPerson, v.null()),
        claimedByMe: v.boolean(),
      }),
    ),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    const mine = await ctx.db
      .query("packingItems")
      .withIndex("by_tripId_and_ownerId", (q) => q.eq("tripId", tripId).eq("ownerId", userId))
      .take(300);
    const group = await ctx.db
      .query("packingItems")
      .withIndex("by_tripId_and_kind", (q) => q.eq("tripId", tripId).eq("kind", "group"))
      .take(300);
    const people = await peopleByIds(
      ctx,
      group.flatMap((i) => (i.claimedBy ? [i.claimedBy] : [])),
    );
    return {
      mine: mine
        .filter((i) => i.kind === "personal")
        .map((i) => ({ id: i._id, name: i.name, done: i.done })),
      group: group.map((i) => ({
        id: i._id,
        name: i.name,
        claimedBy: i.claimedBy ? (people.get(i.claimedBy) ?? null) : null,
        claimedByMe: i.claimedBy === userId,
      })),
    };
  },
});

export const addPersonal = mutation({
  args: { tripId: v.id("trips"), name: v.string() },
  returns: v.id("packingItems"),
  handler: async (ctx, { tripId, name }) => {
    const { userId } = await requireWritableMember(ctx, tripId);
    return await ctx.db.insert("packingItems", {
      tripId,
      kind: "personal",
      name: clean(name),
      ownerId: userId,
      done: false,
    });
  },
});

/** Pack / unpack one of your own items. */
export const togglePersonal = mutation({
  args: { itemId: v.id("packingItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.kind !== "personal" || item.ownerId !== userId) throw new ConvexError("Nicht deine Tasche");
    await ctx.db.patch("packingItems", itemId, { done: !item.done });
    return null;
  },
});

export const addGroup = mutation({
  args: { tripId: v.id("trips"), name: v.string() },
  returns: v.id("packingItems"),
  handler: async (ctx, { tripId, name }) => {
    await requireWritableMember(ctx, tripId);
    return await ctx.db.insert("packingItems", { tripId, kind: "group", name: clean(name), done: false });
  },
});

/** "Bring ich mit". */
export const claimGroup = mutation({
  args: { itemId: v.id("packingItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.kind !== "group") throw new ConvexError("Kein gemeinsamer Eintrag");
    if (item.claimedBy && item.claimedBy !== userId) throw new ConvexError("Bringt schon jemand mit");
    await ctx.db.patch("packingItems", itemId, { claimedBy: userId });
    return null;
  },
});

/** "Doch nicht": only your own claim. */
export const unclaimGroup = mutation({
  args: { itemId: v.id("packingItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.kind !== "group" || item.claimedBy !== userId) throw new ConvexError("Nur deine eigenen Zusagen");
    await ctx.db.patch("packingItems", itemId, { claimedBy: undefined });
    return null;
  },
});

/** Personal items: owner only. Group items: any member. */
export const remove = mutation({
  args: { itemId: v.id("packingItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.kind === "personal" && item.ownerId !== userId) throw new ConvexError("Nicht deine Tasche");
    await ctx.db.delete("packingItems", itemId);
    return null;
  },
});
