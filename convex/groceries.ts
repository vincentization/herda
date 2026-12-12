import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

const MAX_NAME = 120;
const MAX_GROUPS = 100;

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

const vItem = v.object({
  id: v.id("groceryItems"),
  name: v.string(),
  done: v.boolean(),
  checkedBy: v.union(vPerson, v.null()),
});

/** Stores a category name for the trip unless it already exists. */
async function ensureGroup(ctx: MutationCtx, tripId: Id<"trips">, name: string) {
  const existing = await ctx.db
    .query("groceryGroups")
    .withIndex("by_tripId_and_name", (q) => q.eq("tripId", tripId).eq("name", name))
    .first();
  if (existing === null) await ctx.db.insert("groceryGroups", { tripId, name });
}

/**
 * Categories with their items, in the order they were created. Includes stored
 * (possibly empty) categories and categories that only exist through items.
 */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.array(v.object({ name: v.string(), items: v.array(vItem) })),
  handler: async (ctx, { tripId }) => {
    await requireMember(ctx, tripId);
    const stored = await ctx.db
      .query("groceryGroups")
      .withIndex("by_tripId_and_name", (q) => q.eq("tripId", tripId))
      .take(MAX_GROUPS);
    const items = await ctx.db
      .query("groceryItems")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(500);
    // Legacy items (before checkedBy existed) fall back to the old claim.
    const checker = (i: (typeof items)[number]) => (i.done ? (i.checkedBy ?? i.claimedBy) : undefined);
    const people = await peopleByIds(
      ctx,
      items.flatMap((i) => {
        const c = checker(i);
        return c ? [c] : [];
      }),
    );

    // Earliest appearance of each name, as a stored category or through its first item.
    const since = new Map<string, number>();
    const seen = (name: string, t: number) => since.set(name, Math.min(since.get(name) ?? t, t));
    for (const g of stored) seen(g.name, g._creationTime);
    for (const i of items) seen(i.group, i._creationTime);

    return [...since.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([name]) => ({
        name,
        items: items
          .filter((i) => i.group === name)
          .map((i) => {
            const c = checker(i);
            return { id: i._id, name: i.name, done: i.done, checkedBy: c ? (people.get(c) ?? null) : null };
          }),
      }));
  },
});

/** Adds an (empty) category. Adding an existing name does nothing. */
export const addGroup = mutation({
  args: { tripId: v.id("trips"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { tripId, name }) => {
    await requireWritableMember(ctx, tripId);
    await ensureGroup(ctx, tripId, clean(name, "Kategorie"));
    return null;
  },
});

export const add = mutation({
  args: { tripId: v.id("trips"), group: v.string(), name: v.string() },
  returns: v.id("groceryItems"),
  handler: async (ctx, args) => {
    const { userId } = await requireWritableMember(ctx, args.tripId);
    const group = clean(args.group, "Kategorie");
    await ensureGroup(ctx, args.tripId, group);
    return await ctx.db.insert("groceryItems", {
      tripId: args.tripId,
      group,
      name: clean(args.name, "Artikel"),
      done: false,
      createdBy: userId,
    });
  },
});

/** Checkbox: checking marks done and records who checked it; unchecking clears both. */
export const toggleDone = mutation({
  args: { itemId: v.id("groceryItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    if (item.done) {
      await ctx.db.patch("groceryItems", itemId, { done: false, checkedBy: undefined, claimedBy: undefined });
    } else {
      await ctx.db.patch("groceryItems", itemId, { done: true, checkedBy: userId });
    }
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

/** Removes a category with all its items. */
export const removeGroup = mutation({
  args: { tripId: v.id("trips"), group: v.string() },
  returns: v.null(),
  handler: async (ctx, { tripId, group }) => {
    await requireWritableMember(ctx, tripId);
    const items = await ctx.db
      .query("groceryItems")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(500);
    for (const item of items) {
      if (item.group === group) await ctx.db.delete("groceryItems", item._id);
    }
    for await (const g of ctx.db
      .query("groceryGroups")
      .withIndex("by_tripId_and_name", (q) => q.eq("tripId", tripId).eq("name", group))) {
      await ctx.db.delete("groceryGroups", g._id);
    }
    return null;
  },
});
