import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Avatar / accent palette from the Herda design system.
export const vColor = v.union(
  v.literal("terracotta"),
  v.literal("sage"),
  v.literal("mustard"),
  v.literal("lake"),
  v.literal("plum"),
  v.literal("khaki"),
);

// Trip modules an orga can switch on/off (Admin → Module).
export const vModules = v.object({
  rides: v.boolean(), // Wer fährt
  groceries: v.boolean(), // Einkauf
  packing: v.boolean(), // Packliste
  roster: v.boolean(), // Küchendienst & Essen
  stay: v.boolean(), // Unterkunft
  crew: v.boolean(), // Herde
});

export const vStay = v.object({
  name: v.optional(v.string()), // "Chalet Bergsonne"
  summary: v.optional(v.string()), // "6 Zimmer · 16 Schlafplätze · Whirlpool"
  address: v.optional(v.string()),
  checkIn: v.optional(v.string()), // "Sa 16:00"
  checkOut: v.optional(v.string()), // "Sa 10:00"
  wifiName: v.optional(v.string()),
  wifiPassword: v.optional(v.string()),
  keybox: v.optional(v.string()), // "4417 · links neben der Tür"
  host: v.optional(v.string()), // "Urs · +41 79 412 88 03"
  houseRules: v.optional(v.array(v.string())),
});

export const vDutyKind = v.union(
  v.literal("Kochen"),
  v.literal("Abwasch"),
  v.literal("Aufräumen"),
);

export default defineSchema({
  // App users. Created by Convex Auth (magic link) via users.createUser.
  // `email` mirrors the verified primary address (needed to match invitations).
  users: defineTable({
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    color: v.optional(vColor),
    homeTown: v.optional(v.string()), // Wohnort / Anreise von
    diet: v.optional(v.string()), // "Vegetarisch"
    allergies: v.optional(v.array(v.string())), // ["Keine Haselnüsse"]
    car: v.optional(v.string()), // "Kein Auto · kann fahren"
    skills: v.optional(v.string()), // "Ski, Erste Hilfe"
    emergencyContact: v.optional(v.string()), // "Tim · +41 78 203 11 54"
    snores: v.optional(v.boolean()),
    activeTripId: v.optional(v.id("trips")),
    hasPassword: v.optional(v.boolean()), // set once the account has a password
  }).index("by_email", ["email"]),

  trips: defineTable({
    name: v.string(), // "Skiwoche in Lenzerheide"
    short: v.string(), // "Skiwoche"
    startDate: v.string(), // ISO "2026-12-19"
    endDate: v.string(),
    joinCode: v.string(), // "lenzi-26"
    splidUrl: v.optional(v.string()),
    archived: v.boolean(),
    modules: vModules,
    stay: v.optional(vStay),
    createdBy: v.id("users"),
  })
    .index("by_joinCode", ["joinCode"])
    .index("by_startDate", ["startDate"]),

  memberships: defineTable({
    tripId: v.id("trips"),
    userId: v.id("users"),
    role: v.union(v.literal("orga"), v.literal("member")),
    status: v.union(v.literal("dabei"), v.literal("vielleicht"), v.literal("abgesagt")),
    takesTrain: v.optional(v.boolean()), // "Ich nehme den Zug"
  })
    .index("by_tripId", ["tripId"])
    .index("by_userId", ["userId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),

  // Email invitations. Accepted automatically when someone signs in with that address.
  invitations: defineTable({
    tripId: v.id("trips"),
    email: v.string(), // lower-cased
    invitedBy: v.id("users"),
    status: v.union(v.literal("pending"), v.literal("accepted")),
    lastSentAt: v.number(),
  })
    .index("by_tripId", ["tripId"])
    .index("by_email_and_status", ["email", "status"])
    .index("by_tripId_and_email", ["tripId", "email"]),

  // ---- Wer fährt ----
  cars: defineTable({
    tripId: v.id("trips"),
    driverId: v.id("users"),
    name: v.string(), // "Mayas Bus"
    from: v.string(), // "Zürich HB · Sa 08:00"
    seats: v.number(), // total incl. driver
  }).index("by_tripId", ["tripId"]),
  carSeats: defineTable({
    tripId: v.id("trips"),
    carId: v.id("cars"),
    userId: v.id("users"),
  })
    .index("by_carId", ["carId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),

  // ---- Unterkunft / Zimmer ----
  rooms: defineTable({
    tripId: v.id("trips"),
    name: v.string(), // "Gipfel"
    beds: v.string(), // "Doppelbett + Etagenbett"
    capacity: v.number(),
  }).index("by_tripId", ["tripId"]),
  roomBeds: defineTable({
    tripId: v.id("trips"),
    roomId: v.id("rooms"),
    userId: v.id("users"),
  })
    .index("by_roomId", ["roomId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),

  // ---- Einkauf ----
  groceryItems: defineTable({
    tripId: v.id("trips"),
    group: v.string(), // "Frühstück", "Getränke", …
    name: v.string(), // "Brötchen ×40"
    claimedBy: v.optional(v.id("users")),
    done: v.boolean(),
  }).index("by_tripId", ["tripId"]),

  // ---- Packliste / Mitbringliste ----
  // kind "personal": owner's own bag ("Deine Tasche"), `done` = gepackt.
  // kind "group": "Bringt jemand mit", `claimedBy` = wer bringt es.
  packingItems: defineTable({
    tripId: v.id("trips"),
    kind: v.union(v.literal("personal"), v.literal("group")),
    name: v.string(),
    ownerId: v.optional(v.id("users")),
    done: v.boolean(),
    claimedBy: v.optional(v.id("users")),
  })
    .index("by_tripId_and_kind", ["tripId", "kind"])
    .index("by_tripId_and_ownerId", ["tripId", "ownerId"]),

  // ---- Küchendienst & Essen ----
  meals: defineTable({
    tripId: v.id("trips"),
    date: v.string(), // ISO day
    breakfast: v.optional(v.string()),
    lunch: v.optional(v.string()),
    dinner: v.optional(v.string()),
    diet: v.optional(v.string()), // "Vegetarisch"
  }).index("by_tripId_and_date", ["tripId", "date"]),
  duties: defineTable({
    tripId: v.id("trips"),
    date: v.string(),
    kind: vDutyKind,
    userId: v.id("users"),
  })
    .index("by_tripId_and_date", ["tripId", "date"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),
});
