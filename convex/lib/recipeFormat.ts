// Pure helpers for scaling and formatting recipe ingredient amounts.
// Shared by convex/recipes.ts (grocery item names) and the Rezepte UI (live scaling).

export type IngredientLike = { name: string; amount?: number | null; unit?: string | null };

const MASS_VOLUME_SMALL: Record<string, { big: string; factor: number }> = {
  g: { big: "kg", factor: 1000 },
  ml: { big: "l", factor: 1000 },
};
const MASS_VOLUME_BIG = new Set(["kg", "l"]);
const PIECES = new Set(["", "stk", "stk.", "stück", "x"]);

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function decimal(value: number): string {
  // Max. 2 decimals, German decimal comma, no trailing zeros.
  const s = (Math.round(value * 100) / 100).toString();
  return s.replace(".", ",");
}

/** 0.5 → "½", 1.5 → "1½", 2 → "2", 0.25 → "¼". */
function fraction(value: number): string {
  const whole = Math.floor(value + 1e-9);
  const rest = value - whole;
  const frac = Math.abs(rest - 0.5) < 1e-6 ? "½" : Math.abs(rest - 0.25) < 1e-6 ? "¼" : Math.abs(rest - 0.75) < 1e-6 ? "¾" : null;
  if (frac === null) return decimal(value);
  return whole === 0 ? frac : `${whole}${frac}`;
}

/** Scales `amount` by servings / baseServings. */
export function scaleAmount(amount: number, servings: number, baseServings: number): number {
  if (!(baseServings > 0)) return amount;
  return (amount * servings) / baseServings;
}

/** Rounds and formats an amount + unit in a kitchen-friendly way ("600 g", "1,2 kg", "1½ Stk"). */
export function formatAmount(amount: number, unit?: string | null): string {
  const u = (unit ?? "").trim();
  const key = u.toLowerCase();
  if (!(amount > 0)) return u;

  const small = MASS_VOLUME_SMALL[key];
  if (small) {
    if (amount >= 1000) {
      const big = roundTo(amount / small.factor, amount >= 10000 ? 0.5 : 0.05);
      return `${decimal(big)} ${small.big}`;
    }
    const step = amount < 10 ? 1 : amount < 50 ? 5 : amount < 250 ? 10 : 25;
    return `${Math.max(1, roundTo(amount, step))} ${u}`;
  }
  if (MASS_VOLUME_BIG.has(key)) {
    const step = amount < 1 ? 0.05 : amount < 10 ? 0.1 : 0.5;
    return `${decimal(Math.max(step, roundTo(amount, step)))} ${u}`;
  }
  if (PIECES.has(key)) {
    const n = amount >= 10 ? Math.round(amount) : Math.max(0.5, roundTo(amount, 0.5));
    return u ? `${fraction(n)} ${u}` : fraction(n);
  }
  // EL, TL, Prise, Bund, Dose, dl, cl, …: quarter steps when small, halves up to 10, whole numbers above.
  const n = amount < 1 ? Math.max(0.25, roundTo(amount, 0.25)) : amount < 10 ? roundTo(amount, 0.5) : Math.round(amount);
  return `${fraction(n)} ${u}`;
}

/** Amount text for an ingredient at the given servings, or "" if it has no amount. */
export function ingredientAmountText(ing: IngredientLike, servings: number, baseServings: number): string {
  if (ing.amount === undefined || ing.amount === null) return (ing.unit ?? "").trim();
  return formatAmount(scaleAmount(ing.amount, servings, baseServings), ing.unit);
}

/** Grocery list item name: "Gruyère · 600 g" (or just "Salz" without amount). */
export function groceryName(ing: IngredientLike, servings: number, baseServings: number): string {
  const amount = ingredientAmountText(ing, servings, baseServings);
  return amount ? `${ing.name.trim()} · ${amount}` : ing.name.trim();
}
