// Rezeptsammlung ("Gruppenrezepte").
//
// Visibility: a user sees every recipe whose `tripId` is a trip they are a
// member of. Creating needs a writable (non-archived) trip; the recipe belongs
// to that trip. Editing / deleting: the creator, or the Orga-Team of the
// recipe's trip. The collection outlives a trip, so recipes of archived trips
// stay editable (only grocery lists of archived trips are read-only).
import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getMembership, requireUserId, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";
import { groceryName } from "./lib/recipeFormat";

const MAX_TITLE = 80;
const MAX_DESCRIPTION = 500;
const MAX_CATEGORY = 30;
const MAX_STEPS = 40;
const MAX_STEP = 600;
const MAX_INGREDIENTS = 60;
const MAX_INGREDIENT_NAME = 60;
const MAX_UNIT = 16;
const MAX_GROUP = 40;
const MAX_SERVINGS = 100;
const MAX_AMOUNT = 100_000;
const MAX_GROCERY_NAME = 120;

const MAX_TRIPS = 100;
const MAX_RECIPES_PER_TRIP = 200;

const vIngredient = v.object({
  name: v.string(),
  amount: v.optional(v.number()),
  unit: v.optional(v.string()),
  group: v.optional(v.string()),
});
type Ingredient = Infer<typeof vIngredient>;

const vRecipeInput = {
  title: v.string(),
  description: v.optional(v.string()),
  servings: v.number(),
  category: v.optional(v.string()),
  steps: v.array(v.string()),
  ingredients: v.array(vIngredient),
};

const vRecipeSummary = v.object({
  id: v.id("recipes"),
  title: v.string(),
  description: v.union(v.string(), v.null()),
  category: v.union(v.string(), v.null()),
  servings: v.number(),
  ingredientCount: v.number(),
  stepCount: v.number(),
  createdBy: v.union(vPerson, v.null()),
  tripId: v.id("trips"),
  tripName: v.string(),
  canEdit: v.boolean(),
});

const vRecipeDetail = v.object({
  id: v.id("recipes"),
  title: v.string(),
  description: v.union(v.string(), v.null()),
  category: v.union(v.string(), v.null()),
  servings: v.number(),
  steps: v.array(v.string()),
  ingredients: v.array(
    v.object({
      name: v.string(),
      amount: v.union(v.number(), v.null()),
      unit: v.union(v.string(), v.null()),
      group: v.union(v.string(), v.null()),
    }),
  ),
  createdBy: v.union(vPerson, v.null()),
  createdByMe: v.boolean(),
  tripId: v.id("trips"),
  tripName: v.string(),
  canEdit: v.boolean(),
});

/* ---------- validation ---------- */

function oneLine(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function required(text: string, label: string, max: number): string {
  const t = oneLine(text);
  if (!t) throw new ConvexError(`${label} fehlt`);
  if (t.length > max) throw new ConvexError(`${label} ist zu lang (max. ${max} Zeichen)`);
  return t;
}

function optional(text: string | undefined, label: string, max: number): string | undefined {
  if (text === undefined) return undefined;
  const t = oneLine(text);
  if (!t) return undefined;
  if (t.length > max) throw new ConvexError(`${label} ist zu lang (max. ${max} Zeichen)`);
  return t;
}

function checkServings(servings: number): number {
  if (!Number.isInteger(servings) || servings < 1 || servings > MAX_SERVINGS) {
    throw new ConvexError(`Portionen müssen zwischen 1 und ${MAX_SERVINGS} liegen`);
  }
  return servings;
}

function cleanRecipe(args: {
  title: string;
  description?: string;
  servings: number;
  category?: string;
  steps: string[];
  ingredients: Ingredient[];
}) {
  const title = required(args.title, "Titel", MAX_TITLE);
  let description: string | undefined;
  if (args.description !== undefined) {
    const d = args.description.trim();
    if (d.length > MAX_DESCRIPTION) throw new ConvexError(`Beschreibung ist zu lang (max. ${MAX_DESCRIPTION} Zeichen)`);
    description = d || undefined;
  }
  const servings = checkServings(args.servings);
  const category = optional(args.category, "Kategorie", MAX_CATEGORY);

  const steps = args.steps.map((s) => s.trim()).filter(Boolean);
  if (steps.length > MAX_STEPS) throw new ConvexError(`Höchstens ${MAX_STEPS} Schritte`);
  for (const s of steps) {
    if (s.length > MAX_STEP) throw new ConvexError(`Ein Schritt ist zu lang (max. ${MAX_STEP} Zeichen)`);
  }

  const ingredients: Ingredient[] = [];
  for (const ing of args.ingredients) {
    const name = oneLine(ing.name);
    if (!name) continue; // empty rows from the form
    if (name.length > MAX_INGREDIENT_NAME) throw new ConvexError(`Zutat «${name.slice(0, 20)}…» ist zu lang`);
    if (ing.amount !== undefined && (!Number.isFinite(ing.amount) || ing.amount < 0 || ing.amount > MAX_AMOUNT)) {
      throw new ConvexError(`Ungültige Menge bei «${name}»`);
    }
    ingredients.push({
      name,
      amount: ing.amount === undefined || ing.amount === 0 ? undefined : ing.amount,
      unit: optional(ing.unit, "Einheit", MAX_UNIT),
      group: optional(ing.group, "Gruppe", MAX_GROUP),
    });
  }
  if (ingredients.length > MAX_INGREDIENTS) throw new ConvexError(`Höchstens ${MAX_INGREDIENTS} Zutaten`);

  return { title, description, servings, category, steps, ingredients };
}

/* ---------- access ---------- */

/** Recipe the caller can see (member of its trip), or throws. */
async function visibleRecipe(ctx: QueryCtx | MutationCtx, recipeId: Id<"recipes">) {
  const userId = await requireUserId(ctx);
  const recipe = await ctx.db.get("recipes", recipeId);
  if (recipe === null) throw new ConvexError("Rezept nicht gefunden");
  const membership = await getMembership(ctx, recipe.tripId, userId);
  if (membership === null) throw new ConvexError("Rezept nicht gefunden");
  return { userId, recipe, membership };
}

function mayEdit(recipe: Doc<"recipes">, userId: Id<"users">, membership: Doc<"memberships">): boolean {
  return recipe.createdBy === userId || membership.role === "orga";
}

async function editableRecipe(ctx: MutationCtx, recipeId: Id<"recipes">) {
  const r = await visibleRecipe(ctx, recipeId);
  if (!mayEdit(r.recipe, r.userId, r.membership)) {
    throw new ConvexError("Nur wer das Rezept erfasst hat oder das Orga-Team kann es ändern");
  }
  return r;
}

/* ---------- queries ---------- */

/** All recipes of the caller's trips ("Gruppenrezepte"), sorted by title. */
export const list = query({
  args: {},
  returns: v.array(vRecipeSummary),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(MAX_TRIPS);

    const rows: Array<{ recipe: Doc<"recipes">; tripName: string; canEdit: boolean }> = [];
    for (const m of memberships) {
      const trip = await ctx.db.get("trips", m.tripId);
      if (trip === null) continue;
      const recipes = await ctx.db
        .query("recipes")
        .withIndex("by_tripId", (q) => q.eq("tripId", m.tripId))
        .take(MAX_RECIPES_PER_TRIP);
      for (const recipe of recipes) {
        rows.push({ recipe, tripName: trip.short || trip.name, canEdit: mayEdit(recipe, userId, m) });
      }
    }

    const people = await peopleByIds(
      ctx,
      rows.map((r) => r.recipe.createdBy),
    );
    rows.sort((a, b) => a.recipe.title.localeCompare(b.recipe.title, "de"));
    return rows.map(({ recipe, tripName, canEdit }) => ({
      id: recipe._id,
      title: recipe.title,
      description: recipe.description ?? null,
      category: recipe.category ?? null,
      servings: recipe.servings,
      ingredientCount: recipe.ingredients.length,
      stepCount: recipe.steps?.length ?? 0,
      createdBy: people.get(recipe.createdBy) ?? null,
      tripId: recipe.tripId,
      tripName,
      canEdit,
    }));
  },
});

/** One recipe with ingredients and steps, or null if it is gone / not visible. */
export const get = query({
  // Plain string so a mangled URL yields null instead of a validation error.
  args: { recipeId: v.string() },
  returns: v.union(vRecipeDetail, v.null()),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const recipeId = ctx.db.normalizeId("recipes", args.recipeId);
    if (recipeId === null) return null;
    const recipe = await ctx.db.get("recipes", recipeId);
    if (recipe === null) return null;
    const membership = await getMembership(ctx, recipe.tripId, userId);
    if (membership === null) return null;
    const trip = await ctx.db.get("trips", recipe.tripId);
    const people = await peopleByIds(ctx, [recipe.createdBy]);
    return {
      id: recipe._id,
      title: recipe.title,
      description: recipe.description ?? null,
      category: recipe.category ?? null,
      servings: recipe.servings,
      steps: recipe.steps ?? [],
      ingredients: recipe.ingredients.map((i) => ({
        name: i.name,
        amount: i.amount ?? null,
        unit: i.unit ?? null,
        group: i.group ?? null,
      })),
      createdBy: people.get(recipe.createdBy) ?? null,
      createdByMe: recipe.createdBy === userId,
      tripId: recipe.tripId,
      tripName: trip ? trip.short || trip.name : "",
      canEdit: mayEdit(recipe, userId, membership),
    };
  },
});

/* ---------- mutations ---------- */

/** New recipe in the given (active, writable) trip. */
export const create = mutation({
  args: { tripId: v.id("trips"), ...vRecipeInput },
  returns: v.id("recipes"),
  handler: async (ctx, { tripId, ...input }) => {
    const { userId } = await requireWritableMember(ctx, tripId);
    const clean = cleanRecipe(input);
    return await ctx.db.insert("recipes", { tripId, createdBy: userId, ...clean });
  },
});

export const update = mutation({
  args: { recipeId: v.id("recipes"), ...vRecipeInput },
  returns: v.null(),
  handler: async (ctx, { recipeId, ...input }) => {
    const { recipe } = await editableRecipe(ctx, recipeId);
    const clean = cleanRecipe(input);
    await ctx.db.replace("recipes", recipeId, {
      tripId: recipe.tripId,
      createdBy: recipe.createdBy,
      ...clean,
    });
    return null;
  },
});

export const remove = mutation({
  args: { recipeId: v.id("recipes") },
  returns: v.null(),
  handler: async (ctx, { recipeId }) => {
    await editableRecipe(ctx, recipeId);
    await ctx.db.delete("recipes", recipeId);
    return null;
  },
});

/** Copies a visible recipe into the given trip (e.g. to adapt it), owned by the caller. */
export const duplicate = mutation({
  args: { recipeId: v.id("recipes"), tripId: v.id("trips") },
  returns: v.id("recipes"),
  handler: async (ctx, { recipeId, tripId }) => {
    const { recipe } = await visibleRecipe(ctx, recipeId);
    const { userId } = await requireWritableMember(ctx, tripId);
    const suffix = " (Kopie)";
    const title = recipe.title.length + suffix.length > MAX_TITLE ? recipe.title.slice(0, MAX_TITLE - suffix.length) + suffix : recipe.title + suffix;
    return await ctx.db.insert("recipes", {
      tripId,
      createdBy: userId,
      title,
      description: recipe.description,
      servings: recipe.servings,
      category: recipe.category,
      steps: recipe.steps,
      ingredients: recipe.ingredients,
    });
  },
});

/**
 * Adds the chosen ingredients (scaled to `servings`) to the grocery list of
 * `tripId`. Item names look like "Gruyère · 600 g"; group = ingredient group,
 * else the recipe title. Returns the number of items added.
 */
export const addToGroceries = mutation({
  args: {
    recipeId: v.id("recipes"),
    tripId: v.id("trips"),
    servings: v.number(),
    ingredientIndexes: v.array(v.number()),
  },
  returns: v.number(),
  handler: async (ctx, { recipeId, tripId, servings, ingredientIndexes }) => {
    const { recipe } = await visibleRecipe(ctx, recipeId);
    await requireWritableMember(ctx, tripId);
    checkServings(servings);

    const indexes = [...new Set(ingredientIndexes)].sort((a, b) => a - b);
    if (indexes.length === 0) throw new ConvexError("Wähle mindestens eine Zutat");
    for (const i of indexes) {
      if (!Number.isInteger(i) || i < 0 || i >= recipe.ingredients.length) {
        throw new ConvexError("Zutat nicht gefunden. Lade das Rezept neu.");
      }
    }

    const fallbackGroup = recipe.title.slice(0, MAX_GROCERY_NAME);
    for (const i of indexes) {
      const ing = recipe.ingredients[i];
      await ctx.db.insert("groceryItems", {
        tripId,
        group: (ing.group ?? fallbackGroup).slice(0, MAX_GROCERY_NAME),
        name: groceryName(ing, servings, recipe.servings).slice(0, MAX_GROCERY_NAME),
        done: false,
      });
    }
    return indexes.length;
  },
});
