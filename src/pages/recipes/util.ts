// Non-component helpers of the Rezepte feature.
import { ConvexError } from 'convex/values'
import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../../convex/_generated/api'
import { ingredientAmountText } from '../../../convex/lib/recipeFormat'

export type RecipeSummary = FunctionReturnType<typeof api.recipes.list>[number]
export type RecipeDetail = NonNullable<FunctionReturnType<typeof api.recipes.get>>

export const CATEGORIES = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snack', 'Dessert', 'Getränke'] as const

export const MAX_SERVINGS = 100

export function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export function portions(n: number) {
  return n === 1 ? '1 Portion' : `${n} Portionen`
}

/** Ingredient label at the given servings: "600 g Gruyère". */
export function ingredientLabel(ing: RecipeDetail['ingredients'][number], servings: number, base: number) {
  const amount = ingredientAmountText(ing, servings, base)
  return amount ? `${amount} ${ing.name}` : ing.name
}

/** Case-insensitive search over title, description, category and creator; optional category filter. */
export function filterRecipes(recipes: RecipeSummary[], search: string, category: string | null) {
  const q = search.trim().toLowerCase()
  return recipes.filter((r) => {
    if (category && r.category !== category) return false
    if (!q) return true
    return [r.title, r.description ?? '', r.category ?? '', r.createdBy?.name ?? ''].some((s) => s.toLowerCase().includes(q))
  })
}
