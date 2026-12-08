import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Initial data model. Extend per module from the README (Küche, Anreise, …).
export default defineSchema({
  profiles: defineTable({
    name: v.string(),
    email: v.string(),
    diet: v.optional(v.string()),
    allergies: v.optional(v.array(v.string())),
    homeTown: v.optional(v.string()),
    snores: v.optional(v.boolean()),
    avatarKey: v.optional(v.string()), // R2 object key
  }).index("by_email", ["email"]),

  trips: defineTable({
    name: v.string(),
    destination: v.string(),
    startDate: v.string(), // ISO date, e.g. "2027-07-14"
    endDate: v.string(),
    accommodation: v.optional(v.string()),
  }).index("by_startDate", ["startDate"]),

  memberships: defineTable({
    tripId: v.id("trips"),
    profileId: v.id("profiles"),
    role: v.union(v.literal("admin"), v.literal("member")),
    status: v.union(
      v.literal("invited"),
      v.literal("accepted"),
      v.literal("declined"),
    ),
  })
    .index("by_trip", ["tripId"])
    .index("by_profile", ["profileId"]),
});
