import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireMember } from "./lib/access";
import { displayName, peopleByIds, vPerson } from "./lib/people";
import { vCompanion } from "./schema";

const rank = (s: "dabei" | "vielleicht" | "gast") => (s === "dabei" ? 0 : s === "vielleicht" ? 1 : 2);

/** Die Herde: everyone who is dabei, vielleicht or Gast (car, bed, tag), Platzhalter (names nobody has picked yet) included. */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    dabei: v.number(), // people only; Kinder and Hunde are counted on their own
    vielleicht: v.number(),
    gaeste: v.number(),
    kinder: v.number(),
    hunde: v.number(),
    members: v.array(
      v.object({
        person: vPerson,
        isSelf: v.boolean(),
        status: v.union(v.literal("dabei"), v.literal("vielleicht"), v.literal("gast")),
        role: v.union(v.literal("orga"), v.literal("member")),
        takesTrain: v.boolean(),
        car: v.union(v.string(), v.null()),
        room: v.union(v.string(), v.null()),
        tag: v.union(v.literal("Orga"), v.literal("Fährt"), v.null()),
        // Platzhalter: on the list, but nobody has picked this name yet (full name for editing).
        placeholder: v.union(v.null(), v.object({ name: v.string() })),
        companion: v.union(vCompanion, v.null()), // Kind / Hund
      }),
    ),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId } = await requireMember(ctx, tripId);
    const ms = await ctx.db
      .query("memberships")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(200);

    // Cars: drivers + seated passengers.
    const driving = new Map<Id<"users">, string>();
    const seated = new Map<Id<"users">, string>();
    const cars = await ctx.db
      .query("cars")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(50);
    for (const car of cars) {
      if (car.driverId) driving.set(car.driverId, car.name);
      const seats = await ctx.db
        .query("carSeats")
        .withIndex("by_carId", (q) => q.eq("carId", car._id))
        .take(50);
      for (const s of seats) seated.set(s.userId, car.name);
    }

    // Rooms.
    const roomOf = new Map<Id<"users">, string>();
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(50);
    for (const room of rooms) {
      const beds = await ctx.db
        .query("roomBeds")
        .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
        .take(50);
      for (const b of beds) roomOf.set(b.userId, room.name);
    }

    // Not listed while "Wer bist du?" is still open: they may yet turn out to be a Platzhalter.
    const visible = ms.filter((m) => m.status !== "abgesagt" && !m.claimPending);
    const people = await peopleByIds(
      ctx,
      visible.map((m) => m.userId),
    );
    const placeholders = new Map<Id<"users">, string>();
    const companions = new Map<Id<"users">, "kind" | "hund">();
    for (const m of visible) {
      const u = await ctx.db.get("users", m.userId);
      if (u?.pending) placeholders.set(m.userId, displayName(u));
      if (u?.companion) companions.set(m.userId, u.companion);
    }
    const members = [];
    for (const m of visible) {
      const person = people.get(m.userId);
      if (!person || m.status === "abgesagt") continue;
      const drives = driving.get(m.userId);
      members.push({
        person,
        isSelf: m.userId === userId,
        status: m.status,
        role: m.role,
        takesTrain: m.takesTrain ?? false,
        car: drives ?? seated.get(m.userId) ?? null,
        room: roomOf.get(m.userId) ?? null,
        tag: m.role === "orga" ? ("Orga" as const) : drives ? ("Fährt" as const) : null,
        placeholder: placeholders.has(m.userId) ? { name: placeholders.get(m.userId)! } : null,
        companion: companions.get(m.userId) ?? null,
      });
    }
    members.sort(
      (a, b) =>
        Number(b.isSelf) - Number(a.isSelf) ||
        Number(!!a.companion) - Number(!!b.companion) || // Kinder and Hunde after the people
        rank(a.status) - rank(b.status) ||
        a.person.name.localeCompare(b.person.name, "de"),
    );
    return {
      dabei: ms.filter((m) => m.status === "dabei" && !companions.has(m.userId)).length,
      vielleicht: ms.filter((m) => m.status === "vielleicht" && !companions.has(m.userId)).length,
      gaeste: visible.filter((m) => m.status === "gast").length,
      kinder: [...companions.values()].filter((c) => c === "kind").length,
      hunde: [...companions.values()].filter((c) => c === "hund").length,
      members,
    };
  },
});
