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
  packing: v.boolean(), // Wer bringt was mit (key kept from the old Packliste)
  roster: v.boolean(), // Küchendienst & Essen
  stay: v.boolean(), // Unterkunft
  crew: v.boolean(), // Herde
  // Galerie. Optional because older trips were stored without it: missing = on.
  // Clients always get a boolean (see trips.active / moduleOn).
  gallery: v.optional(v.boolean()),
});

/** Modules as sent to clients: every key is a boolean. */
export const vModulesOut = v.object({ ...vModules.fields, gallery: v.boolean() });

// Handtücher / Bettwäsche: "provided" = in der Unterkunft vorhanden, "bring" = selber mitbringen.
export const vLinen = v.union(v.literal("provided"), v.literal("bring"));

export const vStay = v.object({
  name: v.optional(v.string()), // "Chalet Bergsonne"
  summary: v.optional(v.string()), // "6 Zimmer · 16 Schlafplätze · Whirlpool"
  address: v.optional(v.string()),
  link: v.optional(v.string()), // listing page (Airbnb, Booking, the house's own site …)
  checkIn: v.optional(v.string()), // "Sa 16:00"
  checkOut: v.optional(v.string()), // "Sa 10:00"
  wifiName: v.optional(v.string()),
  wifiPassword: v.optional(v.string()),
  keybox: v.optional(v.string()), // "4417 · links neben der Tür"
  host: v.optional(v.string()), // "Urs · +41 79 412 88 03"
  houseRules: v.optional(v.array(v.string())),
  towels: v.optional(vLinen),
  bedding: v.optional(vLinen),
});

// Stauraum of a vehicle: "Help" (barely any room) · "Geht" · "Genug".
export const vStorage = v.union(v.literal("help"), v.literal("geht"), v.literal("genug"));

// One meal of a trip day. Labels: Frühstück · Mittagessen · Abendessen.
export const vMealSlot = v.union(v.literal("fruehstueck"), v.literal("mittag"), v.literal("abend"));
// What someone does for a meal: cook it, or help (Küchendienst: abwaschen, aufräumen).
export const vShiftRole = v.union(v.literal("koch"), v.literal("dienst"));

// Veraltet: only for the legacy `duties` table until roster:migrateLegacy has run.
export const vDutyKind = v.union(
  v.literal("Kochen"),
  v.literal("Abwasch"),
  v.literal("Aufräumen"),
);

export const vCompanion = v.union(v.literal("kind"), v.literal("hund"));
// How a Hund's avatar looks (see src/lib/dogHeads.ts).
export const vDogLook = v.union(
  v.literal("labrador"),
  v.literal("husky"),
  v.literal("pudel"),
  v.literal("bulldogge"),
  v.literal("jagdhund"),
  v.literal("shiba"),
  v.literal("schnauzer"),
  v.literal("spaniel"),
  v.literal("bullterrier"),
);

export const vMemberStatus = v.union(v.literal("dabei"), v.literal("vielleicht"), v.literal("abgesagt"), v.literal("gast"));

export default defineSchema({
  // App users. Created by Convex Auth (magic link) via users.createUser.
  // `email` mirrors the verified primary address.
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
    phone: v.optional(v.string()), // "+41 79 412 88 03"
    snores: v.optional(v.boolean()),
    activeTripId: v.optional(v.id("trips")),
    hasPassword: v.optional(v.boolean()), // set once the account has a password
    // Platzhalter: a name the Orga put on the trip before the person has an account. Counts as
    // a full member (seat, bed, duties …) and is taken over by whoever picks it after joining
    // via the trip link ("Wer bist du?"), see lib/placeholders.
    pending: v.optional(v.boolean()),
    // Kinder und Hunde: entries on a trip's list that never get an account (always `pending`).
    // They take seats in cars and beds, but no Küchendienst, can't drive, and nobody can pick
    // them in "Wer bist du?".
    companion: v.optional(vCompanion),
    dogLook: v.optional(vDogLook), // Hunde only: picked in die Herde, default Labrador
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
    // "gast": joined via the link but not on the Orga's list. Shows in die Herde, but is not
    // counted (Küchendienst share, Brötchen, seats needed …) until the Orga makes them a Teilnehmer.
    status: vMemberStatus,
    // "Ich reise individuell an" (was "Ich nehme den Zug"; field name kept so no data migration is needed).
    takesTrain: v.optional(v.boolean()),
    // Joined via the trip link: asked "Wer bist du?" until they pick a name from the list
    // (standIns.claim) or join as Gast under their own name (standIns.joinAsGuest).
    claimPending: v.optional(v.boolean()),
  })
    .index("by_tripId", ["tripId"])
    .index("by_userId", ["userId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),

  // ---- Wer fährt ----
  // Vehicles. Any member can add one; the driver is optional ("Fahrer gesucht") and
  // one person drives at most one car. The driver's seat counts in `seats`.
  cars: defineTable({
    tripId: v.id("trips"),
    driverId: v.optional(v.id("users")), // missing = Fahrer gesucht
    name: v.string(), // "Mayas Bus"
    description: v.optional(v.string()), // "Mietbus, Dachbox, Hund fährt mit"
    homeTown: v.optional(v.string()), // Wohnort, where the car starts from ("Zürich")
    from: v.string(), // "Zürich HB · Sa 08:00"
    seats: v.number(), // total incl. driver
    storage: v.optional(vStorage), // Stauraum
    luggage: v.optional(v.number()), // veraltet: bag count, read as `storage` fallback, cleared on save
    // Hin- und Rückfahrt (someone may arrive later / leave earlier than the trip). ISO date + "HH:MM".
    outDate: v.optional(v.string()),
    outTime: v.optional(v.string()),
    backDate: v.optional(v.string()),
    backTime: v.optional(v.string()),
    createdBy: v.optional(v.id("users")), // missing on older cars (= the driver, who was required then)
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
    done: v.boolean(),
    checkedBy: v.optional(v.id("users")), // wer hat abgehakt
    claimedBy: v.optional(v.id("users")), // veraltet ("Vergeben"), nur für alte Daten
    createdBy: v.optional(v.id("users")), // wer hat's angelegt (missing on older items); for Abzeichen
  }).index("by_tripId", ["tripId"]),
  // Kategorien der Einkaufsliste, damit auch leere gespeichert bleiben.
  // Items verweisen per Name (groceryItems.group); Gruppen, die nur über Items
  // existieren (alte Daten, Rezepte, Seed), zeigt groceries.list trotzdem an.
  groceryGroups: defineTable({
    tripId: v.id("trips"),
    name: v.string(),
  }).index("by_tripId_and_name", ["tripId", "name"]),

  // ---- Packliste (veraltet) ----
  // Replaced by "Wer bringt was mit" (bringCategories/bringItems/bringClaims).
  // Kept only so existing documents still validate; nothing reads or writes it.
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

  // ---- Wer bringt was mit ----
  // Categories ("Küche", "Spiele") hold items; several people can claim one item.
  bringCategories: defineTable({
    tripId: v.id("trips"),
    name: v.string(),
  }).index("by_tripId", ["tripId"]),
  bringItems: defineTable({
    tripId: v.id("trips"),
    categoryId: v.id("bringCategories"),
    name: v.string(),
    createdBy: v.optional(v.id("users")), // missing on older items; for Abzeichen
  })
    .index("by_tripId", ["tripId"])
    .index("by_categoryId", ["categoryId"]),
  bringClaims: defineTable({
    tripId: v.id("trips"),
    itemId: v.id("bringItems"),
    userId: v.id("users"),
  })
    .index("by_tripId", ["tripId"])
    .index("by_itemId_and_userId", ["itemId", "userId"]),

  // ---- Küchendienst & Essen ----
  // One meal of one day. Missing documents mean "default settings" (see convex/roster.ts);
  // a document is written on the first edit or sign-up.
  mealSlots: defineTable({
    tripId: v.id("trips"),
    date: v.string(), // ISO day
    slot: vMealSlot,
    title: v.optional(v.string()), // "Käsefondue"
    description: v.optional(v.string()),
    recipeId: v.optional(v.id("recipes")),
    time: v.optional(v.string()), // "19:00"
    cooks: v.number(), // Köche needed
    hidden: v.boolean(), // not served this day (doesn't count for the quota)
    dutyRequired: v.boolean(), // Küchendienst needed
    helpers: v.number(), // Küchendienst helpers needed (0 unless dutyRequired)
  }).index("by_tripId_and_date", ["tripId", "date"]),
  mealShifts: defineTable({
    tripId: v.id("trips"),
    mealId: v.id("mealSlots"),
    role: vShiftRole,
    userId: v.id("users"),
  })
    .index("by_tripId", ["tripId"])
    .index("by_mealId", ["mealId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),
  // Web-Push subscription of one browser/device (for the 20-Uhr Brötchen reminder).
  pushSubscriptions: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index("by_userId", ["userId"])
    .index("by_endpoint", ["endpoint"]),

  // ---- Freunde: Gruscheln ----
  // One poke from one person to another. `seenAt` is set once the recipient has
  // dismissed it (or gruschelt back); until then the sender can't gruscheln again.
  gruschels: defineTable({
    fromId: v.id("users"),
    toId: v.id("users"),
    seenAt: v.optional(v.number()),
  })
    .index("by_toId_and_seenAt", ["toId", "seenAt"])
    .index("by_fromId_and_toId", ["fromId", "toId"]),

  // Brötchen wish of one person for the Frühstück of one day (asked the evening before).
  // No document = not answered yet; count 0 = no Brötchen.
  rollOrders: defineTable({
    tripId: v.id("trips"),
    date: v.string(), // ISO day of the Frühstück
    userId: v.id("users"),
    count: v.number(),
  })
    .index("by_tripId_and_date", ["tripId", "date"])
    .index("by_tripId_and_date_and_userId", ["tripId", "date", "userId"])
    .index("by_tripId_and_userId", ["tripId", "userId"]),
  // Veraltet: day-based meals and duties, migrated by roster:migrateLegacy.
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
  // ======================================================================
  // ---- Rezepte (Agent: recipes) ----
  // Group recipe collection. Visible to everyone who shares a trip with the
  // trip the recipe was created in (see convex/recipes.ts for the rule).
  recipes: defineTable({
    tripId: v.id("trips"), // trip it was created in (defines the "Herde" that sees it)
    createdBy: v.id("users"),
    title: v.string(), // "Käsefondue"
    description: v.optional(v.string()),
    servings: v.number(), // base servings the ingredient amounts refer to
    category: v.optional(v.string()), // "Abendessen", "Frühstück", …
    steps: v.optional(v.array(v.string())),
    ingredients: v.array(
      v.object({
        name: v.string(), // "Gruyère"
        amount: v.optional(v.number()), // 400
        unit: v.optional(v.string()), // "g"
        group: v.optional(v.string()), // grocery group, e.g. "Kühlregal"
      }),
    ),
  })
    .index("by_tripId", ["tripId"])
    .index("by_createdBy", ["createdBy"]),

  // ---- Foto-Galerie (Agent: photos) ----
  photos: defineTable({
    tripId: v.id("trips"),
    uploadedBy: v.id("users"),
    storageId: v.id("_storage"),
    caption: v.optional(v.string()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    takenAt: v.optional(v.number()), // ms, from the file (lastModified) if known
  })
    .index("by_tripId", ["tripId"])
    .index("by_tripId_and_uploadedBy", ["tripId", "uploadedBy"]),
  photoLikes: defineTable({
    photoId: v.id("photos"),
    tripId: v.id("trips"),
    userId: v.id("users"),
  })
    .index("by_photoId", ["photoId"])
    .index("by_photoId_and_userId", ["photoId", "userId"]),

  // ---- Beerpong (Agent: beerpong) ----
  // A global player list (names; linked to an account once picked as a
  // Mitreisender) and tournaments, optionally assigned to a trip, with
  // no fixed schedule: anyone logs single results
  // (1v1 or 2v2, always 6 cups per side) until the tournament is ended.
  beerpongPlayers: defineTable({
    name: v.string(),
    nameKey: v.string(), // lowercased name, for the duplicate check
    games: v.number(), // results this player appears in (all tournaments)
    createdBy: v.id("users"),
    userId: v.optional(v.id("users")), // set when picked as a Mitreisender of a trip
  })
    .index("by_nameKey", ["nameKey"])
    .index("by_userId", ["userId"]),
  beerpongTournaments: defineTable({
    name: v.string(),
    status: v.union(v.literal("open"), v.literal("done")),
    createdBy: v.id("users"),
    tripId: v.optional(v.id("trips")), // optional: its Mitreisende are offered as players
    endedAt: v.optional(v.number()),
    // Set when ended: everyone tied at the top of the standings.
    championIds: v.optional(v.array(v.id("beerpongPlayers"))),
    championId: v.optional(v.id("beerpongPlayers")), // legacy single champion, read as fallback
  }).index("by_status", ["status"]),
  beerpongMatches: defineTable({
    tournamentId: v.id("beerpongTournaments"),
    teamA: v.array(v.id("beerpongPlayers")),
    teamB: v.array(v.id("beerpongPlayers")),
    winner: v.union(v.literal("A"), v.literal("B")),
    cupsLeft: v.number(), // cups the winners still had standing (1–6); losers always 0
    createdBy: v.id("users"),
  }).index("by_tournamentId", ["tournamentId"]),

  // Short code printed in a sign-in mail, next to the link (convex/loginCodes.ts). Typed into the app,
  // it stands in for the link's long code, e.g. when the mail opens in another browser than the PWA.
  loginCodes: defineTable({
    email: v.string(), // lower case
    code: v.string(), // 6 digits
    emailCode: v.string(), // the `code` of the emailed link
    expiresAt: v.number(),
    failedAttempts: v.number(),
  }).index("by_email", ["email"]),
});
