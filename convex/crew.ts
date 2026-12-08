import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

/** Die Herde: everyone who is dabei or vielleicht, with their car, bed and tag. */
export const list = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    dabei: v.number(),
    vielleicht: v.number(),
    members: v.array(
      v.object({
        person: vPerson,
        isSelf: v.boolean(),
        status: v.union(v.literal("dabei"), v.literal("vielleicht")),
        role: v.union(v.literal("orga"), v.literal("member")),
        takesTrain: v.boolean(),
        car: v.union(v.string(), v.null()),
        room: v.union(v.string(), v.null()),
        tag: v.union(v.literal("Orga"), v.literal("Fährt"), v.null()),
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
      driving.set(car.driverId, car.name);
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

    const visible = ms.filter((m) => m.status !== "abgesagt");
    const people = await peopleByIds(
      ctx,
      visible.map((m) => m.userId),
    );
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
      });
    }
    members.sort(
      (a, b) =>
        Number(b.isSelf) - Number(a.isSelf) ||
        Number(a.status === "vielleicht") - Number(b.status === "vielleicht") ||
        a.person.name.localeCompare(b.person.name, "de"),
    );
    return {
      dabei: ms.filter((m) => m.status === "dabei").length,
      vielleicht: ms.filter((m) => m.status === "vielleicht").length,
      members,
    };
  },
});
