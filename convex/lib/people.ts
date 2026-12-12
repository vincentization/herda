import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { vColor, vCompanion, vDogLook } from "../schema";

export const COLORS = ["lake", "terracotta", "sage", "mustard", "plum", "khaki"] as const;
export type Color = (typeof COLORS)[number];

/** Compact person view used everywhere in the UI (avatar + name). */
export const vPerson = v.object({
  id: v.id("users"),
  name: v.string(), // first name / display name
  initials: v.string(), // "NW"
  color: vColor,
  companion: v.optional(vCompanion), // Kind / Hund: drawn as a little dog or child instead of initials
  dogLook: v.optional(vDogLook), // Hunde: which dog head
});
export type Person = Infer<typeof vPerson>;

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function colorFor(id: string): Color {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function displayName(user: Doc<"users">): string {
  return user.name?.trim() || user.email?.split("@")[0] || "Neu";
}

export function personOf(user: Doc<"users">): Person {
  const full = displayName(user);
  return {
    id: user._id,
    name: full.split(/\s+/)[0],
    initials: initialsOf(full),
    color: user.color ?? colorFor(user._id),
    ...(user.companion ? { companion: user.companion } : {}),
    ...(user.companion === "hund" && user.dogLook ? { dogLook: user.dogLook } : {}),
  };
}

/** Load several users as Person views (missing users are skipped). */
export async function peopleByIds(ctx: QueryCtx, ids: Id<"users">[]): Promise<Map<Id<"users">, Person>> {
  const map = new Map<Id<"users">, Person>();
  for (const id of new Set(ids)) {
    const u = await ctx.db.get("users", id);
    if (u) map.set(id, personOf(u));
  }
  return map;
}
