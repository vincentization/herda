import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

const MAX_NAME = 120;

function clean(text: string, label: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) throw new ConvexError(`${label} fehlt`);
  if (t.length > MAX_NAME) throw new ConvexError(`${label} ist zu lang`);
  return t;
}

/** Loads the item and checks that the caller may edit its (non-archived) trip. */
async function writableItem(ctx: MutationCtx, itemId: Id<"groceryItems">) {
  const item = await ctx.db.get("groceryItems", itemId);
  if (item === null) throw new ConvexError("Artikel nicht gefunden");
  const { userId } = await requireWritableMember(ctx, item.tripId);
  return { item, userId };
}

/** All grocery items of a trip in creation order (groups = first appearance). */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.array(
    v.object({
      id: v.id("groceryItems"),
      group: v.string(),
      name: v.string(),
      done: v.boolean(),
      claimedBy: v.union(vPerson, v.null()),
      claimedByMe: v.boolean(),
    }),
  ),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    const items = await ctx.db
      .query("groceryItems")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(500);
    const people = await peopleByIds(
      ctx,
      items.flatMap((i) => (i.claimedBy ? [i.claimedBy] : [])),
    );
    return items.map((i) => ({
      id: i._id,
      group: i.group,
      name: i.name,
      done: i.done,
      claimedBy: i.claimedBy ? (people.get(i.claimedBy) ?? null) : null,
      claimedByMe: i.claimedBy === userId,
    }));
  },
});

export const add = mutation({
  args: { tripId: v.id("trips"), group: v.string(), name: v.string() },
  returns: v.id("groceryItems"),
  handler: async (ctx, args) => {
    await requireWritableMember(ctx, args.tripId);
    return await ctx.db.insert("groceryItems", {
      tripId: args.tripId,
      group: clean(args.group, "Gruppe"),
      name: clean(args.name, "Artikel"),
      done: false,
    });
  },
});

/** Checkbox: checking marks done and claims it for the caller if unclaimed; unchecking clears done. */
export const toggleDone = mutation({
  args: { itemId: v.id("groceryItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.done) {
      await ctx.db.patch("groceryItems", itemId, { done: false });
    } else {
      await ctx.db.patch("groceryItems", itemId, { done: true, claimedBy: item.claimedBy ?? userId });
    }
    return null;
  },
});

/** "Übernehmen": claim an open item without marking it done. */
export const claim = mutation({
  args: { itemId: v.id("groceryItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.claimedBy && item.claimedBy !== userId) throw new ConvexError("Schon vergeben");
    await ctx.db.patch("groceryItems", itemId, { claimedBy: userId });
    return null;
  },
});

/** Give back your own claim (the item stays on the list, open and not done). */
export const unclaim = mutation({
  args: { itemId: v.id("groceryItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.claimedBy !== userId) throw new ConvexError("Nur deine eigenen Artikel");
    await ctx.db.patch("groceryItems", itemId, { claimedBy: undefined, done: false });
    return null;
  },
});

/** Any member may remove an item. */
export const remove = mutation({
  args: { itemId: v.id("groceryItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    await writableItem(ctx, itemId);
    await ctx.db.delete("groceryItems", itemId);
    return null;
  },
});
