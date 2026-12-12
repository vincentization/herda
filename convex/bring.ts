// "Wer bringt was mit": categories with items; any number of members can claim an item.
import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

const MAX_NAME = 120;
const MAX_CATEGORIES = 50;
const MAX_ITEMS = 500;

function clean(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) throw new ConvexError("Bitte einen Namen eingeben");
  if (t.length > MAX_NAME) throw new ConvexError("Der Name ist zu lang");
  return t;
}

async function writableItem(ctx: MutationCtx, itemId: Id<"bringItems">) {
  const item = await ctx.db.get("bringItems", itemId);
  if (item === null) throw new ConvexError("Eintrag nicht gefunden");
  const { userId } = await requireWritableMember(ctx, item.tripId);
  return { item, userId };
}

async function deleteItem(ctx: MutationCtx, itemId: Id<"bringItems">) {
  for await (const claim of ctx.db
    .query("bringClaims")
    .withIndex("by_itemId_and_userId", (q) => q.eq("itemId", itemId))) {
    await ctx.db.delete("bringClaims", claim._id);
  }
  await ctx.db.delete("bringItems", itemId);
}

const vItem = v.object({
  id: v.id("bringItems"),
  name: v.string(),
  claimers: v.array(vPerson),
  claimedByMe: v.boolean(),
});

export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.array(
    v.object({
      id: v.id("bringCategories"),
      name: v.string(),
      items: v.array(vItem),
    }),
  ),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    const categories = await ctx.db
      .query("bringCategories")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(MAX_CATEGORIES);
    const items = await ctx.db
      .query("bringItems")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(MAX_ITEMS);
    const claims = await ctx.db
      .query("bringClaims")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(MAX_ITEMS * 10);
    const people = await peopleByIds(ctx, claims.map((c) => c.userId));

    const claimsByItem = new Map<Id<"bringItems">, Id<"users">[]>();
    for (const c of claims) {
      const list = claimsByItem.get(c.itemId) ?? [];
      list.push(c.userId);
      claimsByItem.set(c.itemId, list);
    }

    return categories.map((cat) => ({
      id: cat._id,
      name: cat.name,
      items: items
        .filter((i) => i.categoryId === cat._id)
        .map((i) => {
          const ids = claimsByItem.get(i._id) ?? [];
          return {
            id: i._id,
            name: i.name,
            claimers: ids.map((id) => people.get(id)).filter((p) => p !== undefined),
            claimedByMe: ids.includes(userId),
          };
        }),
    }));
  },
});

export const addCategory = mutation({
  args: { tripId: v.id("trips"), name: v.string() },
  returns: v.id("bringCategories"),
  handler: async (ctx, { tripId, name }) => {
    await requireWritableMember(ctx, tripId);
    return await ctx.db.insert("bringCategories", { tripId, name: clean(name) });
  },
});

/** Removes the category with all its items and claims. */
export const removeCategory = mutation({
  args: { categoryId: v.id("bringCategories") },
  returns: v.null(),
  handler: async (ctx, { categoryId }) => {
    const cat = await ctx.db.get("bringCategories", categoryId);
    if (cat === null) throw new ConvexError("Kategorie nicht gefunden");
    await requireWritableMember(ctx, cat.tripId);
    for await (const item of ctx.db.query("bringItems").withIndex("by_categoryId", (q) => q.eq("categoryId", categoryId))) {
      await deleteItem(ctx, item._id);
    }
    await ctx.db.delete("bringCategories", categoryId);
    return null;
  },
});

export const addItem = mutation({
  args: { categoryId: v.id("bringCategories"), name: v.string() },
  returns: v.id("bringItems"),
  handler: async (ctx, { categoryId, name }) => {
    const cat = await ctx.db.get("bringCategories", categoryId);
    if (cat === null) throw new ConvexError("Kategorie nicht gefunden");
    const { userId } = await requireWritableMember(ctx, cat.tripId);
    return await ctx.db.insert("bringItems", { tripId: cat.tripId, categoryId, name: clean(name), createdBy: userId });
  },
});

export const removeItem = mutation({
  args: { itemId: v.id("bringItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    await writableItem(ctx, itemId);
    await deleteItem(ctx, itemId);
    return null;
  },
});

/** "Bring ich mit" / "Doch nicht" for the caller. */
export const toggleClaim = mutation({
  args: { itemId: v.id("bringItems") },
  returns: v.null(),
  handler: async (ctx, { itemId }) => {
    const { item, userId } = await writableItem(ctx, itemId);
    const existing = await ctx.db
      .query("bringClaims")
      .withIndex("by_itemId_and_userId", (q) => q.eq("itemId", itemId).eq("userId", userId))
      .unique();
    if (existing) await ctx.db.delete("bringClaims", existing._id);
    else await ctx.db.insert("bringClaims", { tripId: item.tripId, itemId, userId });
    return null;
  },
});
