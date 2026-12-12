import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireOrga, requireUserId } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";
import { vMemberStatus } from "./schema";

const vModuleKey = v.union(
  v.literal("rides"),
  v.literal("groceries"),
  v.literal("packing"),
  v.literal("roster"),
  v.literal("stay"),
  v.literal("crew"),
  v.literal("gallery"),
);
const vRole = v.union(v.literal("orga"), v.literal("member"));

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const JOIN_CODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Orga of a trip that is not archived (archived trips are read-only). */
async function requireWritableOrga(ctx: QueryCtx | MutationCtx, tripId: Id<"trips">) {
  const m = await requireOrga(ctx, tripId);
  if (m.trip.archived) throw new ConvexError("Frühere Reise. Stelle sie zuerst wieder her.");
  return m;
}

export function normaliseJoinCode(code: string): string {
  return code.trim().toLowerCase();
}

type TripFields = {
  name: string;
  short: string;
  startDate: string;
  endDate: string;
  joinCode: string;
  splidUrl?: string;
};

/** Trim + validate trip settings; throws German errors. */
async function cleanTripFields(
  ctx: MutationCtx,
  input: TripFields,
  currentTripId: Id<"trips"> | null,
): Promise<{ name: string; short: string; startDate: string; endDate: string; joinCode: string; splidUrl: string | undefined }> {
  const name = input.name.trim();
  const short = input.short.trim();
  const joinCode = normaliseJoinCode(input.joinCode);
  const splidUrl = input.splidUrl?.trim() || undefined;
  if (!name) throw new ConvexError("Gib der Reise einen Namen.");
  if (!short) throw new ConvexError("Gib der Reise einen Kurznamen.");
  if (name.length > 80 || short.length > 30) throw new ConvexError("Der Name ist zu lang.");
  if (!ISO_DATE.test(input.startDate) || !ISO_DATE.test(input.endDate)) throw new ConvexError("Wähle Start und Ende.");
  if (input.endDate < input.startDate) throw new ConvexError("Das Ende liegt vor dem Start.");
  if (joinCode.length < 3 || joinCode.length > 40 || !JOIN_CODE.test(joinCode)) {
    throw new ConvexError("Der Code darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten (3–40 Zeichen).");
  }
  if (splidUrl !== undefined && !/^https?:\/\/\S+$/.test(splidUrl)) throw new ConvexError("Der Splid-Link muss mit https:// beginnen.");
  const taken = await ctx.db
    .query("trips")
    .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode))
    .take(2);
  if (taken.some((t) => t._id !== currentTripId)) throw new ConvexError("Dieser Code ist schon vergeben.");
  return { name, short, startDate: input.startDate, endDate: input.endDate, joinCode, splidUrl };
}

/** Admin → Module: switch a module on/off. */
export const setModule = mutation({
  args: { tripId: v.id("trips"), module: vModuleKey, on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { tripId, module, on }) => {
    const { trip } = await requireWritableOrga(ctx, tripId);
    await ctx.db.patch("trips", tripId, { modules: { ...trip.modules, [module]: on } });
    return null;
  },
});

/** Members of the trip with their role (Orga-Team list + "Zum Orga-Team hinzufügen"). Orga only. */
export const members = query({
  args: { tripId: v.id("trips") },
  returns: v.array(
    v.object({
      person: vPerson,
      role: vRole,
      status: vMemberStatus,
      isSelf: v.boolean(),
    }),
  ),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireOrga(ctx, tripId);
    const ms = await ctx.db
      .query("memberships")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(200);
    const people = await peopleByIds(
      ctx,
      ms.map((m) => m.userId),
    );
    const out = [];
    for (const m of ms) {
      const person = people.get(m.userId);
      // Still on "Wer bist du?": not a person of their own yet.
      if (!person || m.claimPending) continue;
      out.push({ person, role: m.role, status: m.status, isSelf: m.userId === userId });
    }
    // Self first, then by name.
    return out.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.person.name.localeCompare(b.person.name, "de"));
  },
});

/** Promote a member to the Orga-Team (or step back to member). */
export const setRole = mutation({
  args: { tripId: v.id("trips"), userId: v.id("users"), role: vRole },
  returns: v.null(),
  handler: async (ctx, { tripId, userId, role }) => {
    await requireWritableOrga(ctx, tripId);
    const target = await ctx.db
      .query("memberships")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", userId))
      .unique();
    if (!target) throw new ConvexError("Diese Person ist nicht Teil der Reise.");
    if (target.role === role) return null;
    if (role === "member") {
      const ms = await ctx.db
        .query("memberships")
        .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
        .take(200);
      if (ms.filter((m) => m.role === "orga").length <= 1) throw new ConvexError("Die Reise braucht mindestens eine Person im Orga-Team.");
    }
    await ctx.db.patch("memberships", target._id, { role });
    return null;
  },
});

/** "Reise archivieren" / "Reise wiederherstellen". */
export const setArchived = mutation({
  args: { tripId: v.id("trips"), archived: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { tripId, archived }) => {
    await requireOrga(ctx, tripId);
    await ctx.db.patch("trips", tripId, { archived });
    return null;
  },
});

/** Admin → Reise: edit name, dates, join code, Splid link. */
export const updateTrip = mutation({
  args: {
    tripId: v.id("trips"),
    name: v.string(),
    short: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    joinCode: v.string(),
    splidUrl: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { tripId, ...fields }) => {
    await requireWritableOrga(ctx, tripId);
    const clean = await cleanTripFields(ctx, fields, tripId);
    await ctx.db.patch("trips", tripId, clean);
    return null;
  },
});

/** "Neue Reise starten": creates the trip, makes the caller orga and activates it. */
export const createTrip = mutation({
  args: {
    name: v.string(),
    short: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    joinCode: v.string(),
    splidUrl: v.optional(v.string()),
  },
  returns: v.id("trips"),
  handler: async (ctx, fields) => {
    const userId = await requireUserId(ctx);
    const clean = await cleanTripFields(ctx, fields, null);
    const tripId = await ctx.db.insert("trips", {
      ...clean,
      archived: false,
      modules: { rides: true, groceries: true, packing: true, roster: true, stay: true, crew: true, gallery: true },
      createdBy: userId,
    });
    await ctx.db.insert("memberships", { tripId, userId, role: "orga", status: "dabei" });
    await ctx.db.patch("users", userId, { activeTripId: tripId });
    return tripId;
  },
});
