// Dev-only demo data, modelled on the "Herda App v4 DE" prototype (Skiwoche in Lenzerheide).
// Run from the dashboard or: npx convex run seed:demo '{"email":"du@beispiel.ch"}'
// The given email becomes Orga; sign in with it to see the trip.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { colorFor } from "./lib/people";

const PEOPLE: Array<[string, string]> = [
  ["Maya Keller", "maya"], ["Jonas Brunner", "jonas"], ["Ravi Patel", "ravi"], ["Kai Lang", "kai"],
  ["Lou Dubois", "lou"], ["Sofia Amato", "sofia"], ["Tom Huber", "tom"], ["Ida Meier", "ida"],
  ["Ben Frei", "ben"], ["Clara Schmid", "clara"], ["Finn Odermatt", "finn"], ["Hanna Roth", "hanna"], ["Max Lehmann", "max"],
];

const DAYS = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"];
// Frühstück, Mittag, Abendessen (the 4th column, "Ernährung", is no longer used).
const MEALS: Array<[string, string, string, string]> = [
  ["Brötchen & Konfitüre", "Snacks für unterwegs", "Raclette-Abend", "Vegetarisch"],
  ["Brot, Müesli, Eier", "Lunchpaket auf der Piste", "Pasta al forno", "Vegetarisch"],
  ["Brot, Müesli, Eier", "Suppe in der Alphütte", "Chili sin carne", "Vegan"],
  ["Pancakes", "Lunchpaket auf der Piste", "Käsefondue", "Vegetarisch"],
  ["Langer Brunch", "Ruhetag: langer Brunch", "Rotes Linsencurry", "Vegan"],
  ["Brot, Müesli, Eier", "Lunchpaket auf der Piste", "Blechpizza", "Auch vegetarisch"],
  ["Brot, Müesli, Eier", "Suppe in der Alphütte", "Abschieds-Rösti", "Vegetarisch"],
  ["Reste-Brunch", "Unterwegs", "Resteessen", "Alles"],
];

export const demo = internalMutation({
  args: { email: v.string(), name: v.optional(v.string()) },
  returns: v.id("trips"),
  handler: async (ctx, { email, name }) => {
    const address = email.trim().toLowerCase();
    let me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", address)).order("desc").first();
    if (!me) {
      const id = await ctx.db.insert("users", { email: address, name: name ?? "Nina Weber" });
      me = (await ctx.db.get("users", id))!;
    }
    const meId = me._id;
    if (!me.name) await ctx.db.patch("users", meId, { name: name ?? "Nina Weber" });
    if (!me.color) await ctx.db.patch("users", meId, { color: "lake" });

    const ids: Record<string, Id<"users">> = {};
    for (const [full, key] of PEOPLE) {
      const mail = `${key}@demo.herda`;
      const existing = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", mail)).unique();
      const id = existing?._id ?? (await ctx.db.insert("users", { email: mail, name: full }));
      if (!existing) await ctx.db.patch("users", id, { color: colorFor(id) });
      ids[key] = id;
    }

    const tripId = await ctx.db.insert("trips", {
      name: "Skiwoche in Lenzerheide",
      short: "Skiwoche",
      startDate: DAYS[0],
      endDate: DAYS[DAYS.length - 1],
      joinCode: `lenzi-26-${Math.random().toString(36).slice(2, 6)}`,
      splidUrl: "https://splid.app",
      archived: false,
      modules: { rides: true, groceries: true, packing: true, roster: true, stay: true, crew: true, gallery: true },
      createdBy: meId,
      stay: {
        name: "Chalet Bergsonne",
        summary: "6 Zimmer · 16 Schlafplätze · Whirlpool",
        address: "Voa Principala 41, 7078 Lenzerheide",
        checkIn: "Sa 16:00",
        checkOut: "Sa 10:00",
        wifiName: "Bergsonne-Guest",
        wifiPassword: "raclette2026",
        keybox: "4417 · links neben der Tür",
        host: "Urs · +41 79 412 88 03",
        towels: "bring",
        bedding: "provided",
        houseRules: ["Skischuhe bleiben im Skiraum.", "Der Whirlpool schliesst um 23:00.", "Glas kommt in die grüne Tonne bei der Garage."],
      },
    });
    await ctx.db.patch("users", meId, { activeTripId: tripId });

    await ctx.db.insert("memberships", { tripId, userId: meId, role: "orga", status: "dabei" });
    for (const [, key] of PEOPLE) {
      const status = key === "kai" || key === "lou" ? "vielleicht" : "dabei";
      await ctx.db.insert("memberships", { tripId, userId: ids[key], role: key === "maya" ? "orga" : "member", status });
    }

    const cars: Array<[string, string, string, number, "help" | "geht" | "genug", string | undefined, string[]]> = [
      ["Mayas Bus", "maya", "Zürich HB · Sa 08:00", 7, "genug", "VW-Bus mit Dachbox, Ski passen rein", ["me", "sofia", "ida", "tom"]],
      ["Jonas’ Volvo", "jonas", "Basel SBB · Sa 07:30", 5, "geht", "Kombi, Skiträger auf dem Dach", ["clara", "finn", "ben"]],
      ["Ravis Golf", "ravi", "Bern · Sa 08:15", 4, "help", undefined, ["hanna", "max"]],
    ];
    const uid = (k: string) => (k === "me" ? meId : ids[k]);
    for (const [carName, driver, from, seats, storage, description, riders] of cars) {
      const carId = await ctx.db.insert("cars", { tripId, driverId: ids[driver], name: carName, from, seats, storage, description, createdBy: ids[driver] });
      for (const r of riders) await ctx.db.insert("carSeats", { tripId, carId, userId: uid(r) });
    }

    const rooms: Array<[string, string, number, string[]]> = [
      ["Gipfel", "Doppelbett + Etagenbett", 4, ["maya", "sofia", "ida"]],
      ["Arve", "2 Einzelbetten", 2, ["jonas", "ben"]],
      ["Lärche", "Doppelbett", 2, ["ravi", "hanna"]],
      ["Stübli", "2 Etagenbetten", 4, ["tom", "finn", "max"]],
      ["Dachboden", "4 Matratzen", 4, ["clara", "kai", "lou"]],
    ];
    for (const [roomName, beds, capacity, sleepers] of rooms) {
      const roomId = await ctx.db.insert("rooms", { tripId, name: roomName, beds, capacity });
      for (const s of sleepers) await ctx.db.insert("roomBeds", { tripId, roomId, userId: ids[s] });
    }

    const gro: Array<[string, Array<[string, string | null, boolean]>]> = [
      ["Frühstück", [["Brötchen ×40", "maya", true], ["Müesli ×4", "sofia", true], ["Eier ×60", "ben", true], ["Konfitüre ×3", "ida", false], ["Haferdrink ×8", null, false]]],
      ["Raclette-Abend", [["Raclettekäse 3 kg", "jonas", true], ["Kartoffeln 4 kg", "jonas", true], ["Essiggurken ×2", "ida", true], ["Pilze", "ida", false]]],
      ["Getränke", [["Wein ×12", "tom", true], ["Bier ×2 Kisten", "ravi", true], ["Saft ×6", "hanna", false], ["Tee & Kaffee", "me", true]]],
      ["Haushalt", [["Spülmittel", "clara", true], ["Müllbeutel", null, false], ["Küchenrolle", "finn", false]]],
    ];
    for (const [group, items] of gro) {
      for (const [itemName, who, done] of items) {
        await ctx.db.insert("groceryItems", { tripId, group, name: itemName, done, checkedBy: done && who ? uid(who) : undefined });
      }
    }

    const bring: Array<[string, Array<[string, string[]]>]> = [
      ["Küche", [["Raclette-Öfen ×2", ["jonas", "ravi"]], ["Fondue-Set", ["ravi"]], ["Gute Messer", []]]],
      ["Spass", [["Bluetooth-Box", ["tom"]], ["Brettspiele", ["me", "ida", "finn"]], ["Schlitten ×3", ["maya"]]]],
      ["Sonstiges", [["Erste-Hilfe-Set", []], ["Verlängerungskabel", ["ben"]]]],
    ];
    for (const [catName, items] of bring) {
      const categoryId = await ctx.db.insert("bringCategories", { tripId, name: catName });
      for (const [itemName, who] of items) {
        const itemId = await ctx.db.insert("bringItems", { tripId, categoryId, name: itemName });
        for (const w of who) await ctx.db.insert("bringClaims", { tripId, itemId, userId: uid(w) });
      }
    }

    const duty: Array<[string[], string[], string[]]> = [
      [["jonas", "ida"], ["maya", "kai"], ["ravi"]],
      [["maya", "ben"], ["sofia", "finn"], ["lou"]],
      [["me", "finn"], ["tom", "hanna"], ["clara"]],
      [["ravi", "clara"], ["jonas", "lou"], ["ida"]],
      [["sofia", "max"], ["ben", "kai"], ["tom"]],
      [["tom", "hanna"], ["me", "ida"], ["maya"]],
      [["kai", "lou"], ["ravi", "clara"], ["finn"]],
      [["ida", "jonas"], ["max", "sofia"], ["me", "hanna", "ben"]],
    ];
    for (let i = 0; i < DAYS.length; i++) {
      const [breakfast, lunch, dinner] = MEALS[i];
      const date = DAYS[i];
      await ctx.db.insert("mealSlots", { tripId, date, slot: "fruehstueck", title: breakfast, time: "08:30", cooks: 1, hidden: false, dutyRequired: true, helpers: 1 });
      // Lunch on the slopes: nobody cooks.
      await ctx.db.insert("mealSlots", { tripId, date, slot: "mittag", title: lunch, time: "12:30", cooks: 0, hidden: false, dutyRequired: false, helpers: 0 });
      const [cook, dish, tidy] = duty[i];
      const helpers = [...dish, ...tidy];
      const dinnerId = await ctx.db.insert("mealSlots", { tripId, date, slot: "abend", title: dinner, time: "19:00", cooks: cook.length, hidden: false, dutyRequired: true, helpers: helpers.length });
      for (const k of cook) await ctx.db.insert("mealShifts", { tripId, mealId: dinnerId, role: "koch", userId: uid(k) });
      for (const k of helpers) await ctx.db.insert("mealShifts", { tripId, mealId: dinnerId, role: "dienst", userId: uid(k) });
    }

    // A past trip for "Frühere Reisen" / "Reise wechseln".
    const pastId = await ctx.db.insert("trips", {
      name: "Wochenende am Moonlake",
      short: "Moonlake",
      startDate: "2026-08-14",
      endDate: "2026-08-17",
      joinCode: `moon-26-${Math.random().toString(36).slice(2, 6)}`,
      archived: true,
      modules: { rides: true, groceries: true, packing: true, roster: true, stay: true, crew: true, gallery: true },
      createdBy: ids.maya,
    });
    await ctx.db.insert("memberships", { tripId: pastId, userId: meId, role: "member", status: "dabei" });
    await ctx.db.insert("memberships", { tripId: pastId, userId: ids.maya, role: "orga", status: "dabei" });

    return tripId;
  },
});
