import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { currentUser, requireUserId } from "./lib/access";
import { colorFor, displayName, initialsOf } from "./lib/people";
import { vColor } from "./schema";

/** Trim; empty → undefined (clears the field on patch). Throws when too long. */
function clean(value: string | undefined, max: number, label: string): string | undefined {
  if (value === undefined) return undefined;
  const s = value.trim();
  if (s.length > max) throw new ConvexError(`${label} ist zu lang (max. ${max} Zeichen)`);
  return s === "" ? undefined : s;
}

/** Trips joined (not abgesagt), meals cooked and cars driven, across all trips of a user. */
export async function statsOf(ctx: QueryCtx, userId: Id<"users">) {
  const memberships = await ctx.db.query("memberships").withIndex("by_userId", (q) => q.eq("userId", userId)).take(100);
  const joined = memberships.filter((m) => m.status !== "abgesagt");
  let cooked = 0;
  let drove = 0;
  for (const m of joined) {
    const shifts = await ctx.db
      .query("mealShifts")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", m.tripId).eq("userId", userId))
      .take(200);
    cooked += shifts.filter((d) => d.role === "koch").length;
    const cars = await ctx.db.query("cars").withIndex("by_tripId", (q) => q.eq("tripId", m.tripId)).take(50);
    drove += cars.filter((c) => c.driverId === userId).length;
  }
  return { trips: joined.length, cooked, drove };
}

const nullableString = v.union(v.string(), v.null());

/** The signed-in user's own profile plus stats across all their trips. */
export const get = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("users"),
      fullName: nullableString,
      name: v.string(),
      email: nullableString,
      phone: nullableString,
      initials: v.string(),
      color: vColor,
      homeTown: nullableString,
      diet: nullableString,
      allergies: v.array(v.string()),
      car: nullableString,
      skills: nullableString,
      emergencyContact: nullableString,
      snores: v.boolean(),
      stats: v.object({ trips: v.number(), cooked: v.number(), drove: v.number() }),
    }),
  ),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const stats = await statsOf(ctx, user._id);
    const full = displayName(user);
    return {
      id: user._id,
      fullName: user.name ?? null,
      name: full.split(/\s+/)[0],
      email: user.email ?? null,
      phone: user.phone ?? null,
      initials: initialsOf(full),
      color: user.color ?? colorFor(user._id),
      homeTown: user.homeTown ?? null,
      diet: user.diet ?? null,
      allergies: user.allergies ?? [],
      car: user.car ?? null,
      skills: user.skills ?? null,
      emergencyContact: user.emergencyContact ?? null,
      snores: user.snores ?? false,
      stats,
    };
  },
});

/** Edit own profile (also the onboarding step: name is required). */
export const update = mutation({
  args: {
    name: v.string(),
    homeTown: v.string(),
    diet: v.string(),
    allergies: v.array(v.string()),
    car: v.string(),
    skills: v.string(),
    emergencyContact: v.string(),
    phone: v.string(),
    snores: v.boolean(),
    color: vColor,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const name = clean(args.name, 60, "Name");
    if (!name) throw new ConvexError("Bitte gib deinen Namen ein");
    if (args.allergies.length > 12) throw new ConvexError("Zu viele Unverträglichkeiten (max. 12)");
    const allergies = args.allergies.map((a) => clean(a, 60, "Unverträglichkeit")).filter((a): a is string => !!a);
    await ctx.db.patch("users", userId, {
      name,
      homeTown: clean(args.homeTown, 60, "Wohnort"),
      diet: clean(args.diet, 60, "Ernährung"),
      allergies: allergies.length ? allergies : undefined,
      car: clean(args.car, 80, "Auto"),
      skills: clean(args.skills, 120, "Kann"),
      emergencyContact: clean(args.emergencyContact, 120, "Notfall Rufnummer"),
      phone: clean(args.phone, 40, "Telefon"),
      snores: args.snores,
      color: args.color,
    });
    return null;
  },
});
