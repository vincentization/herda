/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

// Sessions live in the auth component; here the identity's subject is the user id itself.
vi.mock("@convex-dev/auth/server", async (orig) => ({
  ...(await orig<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject.split("|")[0] ?? null,
}));

async function setup() {
  const t = convexTest(schema, modules);
  const { orga, tripId, carId } = await t.run(async (ctx) => {
    const orga = await ctx.db.insert("users", { name: "Orga", email: "orga@x.ch" });
    const tripId = await ctx.db.insert("trips", {
      name: "Skiwoche",
      short: "Ski",
      startDate: "2026-12-19",
      endDate: "2026-12-26",
      joinCode: "ski-26",
      archived: false,
      modules: { rides: true, groceries: true, packing: true, roster: true, stay: true, crew: true },
      createdBy: orga,
    });
    await ctx.db.insert("memberships", { tripId, userId: orga, role: "orga", status: "dabei" });
    const carId = await ctx.db.insert("cars", { tripId, driverId: orga, name: "Bus", from: "Zürich", seats: 5 });
    return { orga, tripId, carId };
  });
  const as = (userId: Id<"users">) => t.withIdentity({ subject: `${userId}|session` });
  const newUser = (email: string) => t.run((ctx) => ctx.db.insert("users", { email }));
  return { t, orga, tripId, carId, as, newUser };
}

describe("Platzhalter + Wer bist du?", () => {
  test("Orga plant Namen ein, neue Person übernimmt Ben samt Autositz", async () => {
    const { t, orga, tripId, carId, as, newUser } = await setup();
    expect(await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna", "Ben Frei", " ", "Anna"] })).toBe(2);
    const open = await as(orga).query(api.standIns.list, { tripId });
    expect(open.map((p) => p.name)).toEqual(["Anna", "Ben Frei"]);
    const ben = open.find((p) => p.name === "Ben Frei")!.id;
    await as(orga).mutation(api.standIns.setCar, { tripId, userId: ben, carId });

    const neu = await newUser("ben@x.ch");
    await as(neu).mutation(api.invitations.joinByCode, { code: "ski-26" });
    const prompt = await as(neu).query(api.standIns.claimPrompt, { tripId });
    expect(prompt?.people.map((p) => p.name)).toEqual(["Anna", "Ben Frei"]);

    await as(neu).mutation(api.standIns.claim, { tripId, userId: ben });
    expect(await as(neu).query(api.standIns.claimPrompt, { tripId })).toBeNull();

    await t.run(async (ctx) => {
      expect(await ctx.db.get("users", ben)).toBeNull();
      const me = await ctx.db.get("users", neu);
      expect(me?.name).toBe("Ben Frei");
      const seats = await ctx.db.query("carSeats").withIndex("by_carId", (q) => q.eq("carId", carId)).collect();
      expect(seats.map((s) => s.userId)).toEqual([neu]);
      const ms = await ctx.db.query("memberships").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).collect();
      const mine = ms.filter((m) => m.userId === neu);
      expect(mine).toHaveLength(1);
      expect(mine[0].status).toBe("dabei"); // the planned place, not Gast
      expect(mine[0].claimPending).toBeUndefined();
    });
    const crew = await as(neu).query(api.crew.list, { tripId });
    expect(crew.members.filter((m) => m.placeholder).map((m) => m.placeholder!.name)).toEqual(["Anna"]);
  });

  test("Derselbe Name kann nur einmal gewählt werden, zweimal wählen geht nicht", async () => {
    const { orga, tripId, as, newUser } = await setup();
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna", "Ben"] });
    const [anna, ben] = (await as(orga).query(api.standIns.list, { tripId })).map((p) => p.id);
    const a = await newUser("a@x.ch");
    const b = await newUser("b@x.ch");
    await as(a).mutation(api.invitations.joinByCode, { code: "ski-26" });
    await as(b).mutation(api.invitations.joinByCode, { code: "ski-26" });
    await as(a).mutation(api.standIns.claim, { tripId, userId: anna });
    await expect(as(b).mutation(api.standIns.claim, { tripId, userId: anna })).rejects.toThrow(/schon jemand gewählt/);
    await expect(as(a).mutation(api.standIns.claim, { tripId, userId: ben })).rejects.toThrow(/schon gewählt/);
    // Orga (not joined via link) is never asked and cannot claim.
    expect(await as(orga).query(api.standIns.claimPrompt, { tripId })).toBeNull();
    await expect(as(orga).mutation(api.standIns.claim, { tripId, userId: ben })).rejects.toThrow();
  });

  test("Nicht-Mitglied kann nichts übernehmen; gefragt wird auch ohne offene Namen", async () => {
    const { orga, tripId, as, newUser } = await setup();
    const outsider = await newUser("o@x.ch");
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna"] });
    const [anna] = (await as(orga).query(api.standIns.list, { tripId })).map((p) => p.id);
    await expect(as(outsider).mutation(api.standIns.claim, { tripId, userId: anna })).rejects.toThrow(/nicht Teil/);

    await as(orga).mutation(api.standIns.remove, { tripId, userId: anna });
    const late = await newUser("l@x.ch");
    await as(late).mutation(api.invitations.joinByCode, { code: "ski-26" });
    expect(await as(late).query(api.standIns.claimPrompt, { tripId })).toEqual({ tripName: "Skiwoche", people: [] });
    // Joining again changes nothing.
    await as(late).mutation(api.standIns.joinAsGuest, { tripId, name: "Lena" });
    await as(late).mutation(api.invitations.joinByCode, { code: "ski-26" });
    expect(await as(late).query(api.standIns.claimPrompt, { tripId })).toBeNull();
  });

  test("Nicht auf der Liste: Gast mit eigenem Namen, zählt nicht, Orga nimmt auf", async () => {
    const { orga, tripId, as, newUser } = await setup();
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna"] });
    const x = await newUser("x@x.ch");
    await as(x).mutation(api.invitations.joinByCode, { code: "ski-26" });
    // Undecided joiners are not listed yet.
    expect((await as(orga).query(api.crew.list, { tripId })).members.some((m) => m.person.id === x)).toBe(false);

    await as(x).mutation(api.standIns.joinAsGuest, { tripId, name: "  Xaver  Muster " });
    expect(await as(x).query(api.standIns.claimPrompt, { tripId })).toBeNull();
    await expect(as(x).mutation(api.standIns.claim, { tripId, userId: (await as(x).query(api.standIns.list, { tripId }))[0].id })).rejects.toThrow(/schon gewählt/);

    let crew = await as(orga).query(api.crew.list, { tripId });
    const row = crew.members.find((m) => m.person.id === x)!;
    expect(row.status).toBe("gast");
    expect(row.person.name).toBe("Xaver");
    expect(crew.dabei).toBe(2); // Orga + Anna
    expect(crew.gaeste).toBe(1);

    await expect(as(x).mutation(api.standIns.makeParticipant, { tripId, userId: x })).rejects.toThrow(/Orga/);
    await as(orga).mutation(api.standIns.makeParticipant, { tripId, userId: x });
    crew = await as(orga).query(api.crew.list, { tripId });
    expect(crew.dabei).toBe(3);
    expect(crew.gaeste).toBe(0);
  });

  test("Brötchen und Beerpong-Spieler wandern mit", async () => {
    const { t, orga, tripId, as, newUser } = await setup();
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna"] });
    const [anna] = (await as(orga).query(api.standIns.list, { tripId })).map((p) => p.id);
    const playerId = await t.run(async (ctx) => {
      await ctx.db.insert("rollOrders", { tripId, date: "2026-12-20", userId: anna, count: 2 });
      return await ctx.db.insert("beerpongPlayers", { name: "Anna", nameKey: "anna", games: 3, createdBy: orga, userId: anna });
    });
    const neu = await newUser("anna@x.ch");
    await as(neu).mutation(api.invitations.joinByCode, { code: "ski-26" });
    await as(neu).mutation(api.standIns.claim, { tripId, userId: anna });
    await t.run(async (ctx) => {
      expect((await ctx.db.get("beerpongPlayers", playerId))?.userId).toBe(neu);
      const orders = await ctx.db.query("rollOrders").withIndex("by_tripId_and_userId", (q) => q.eq("tripId", tripId).eq("userId", neu)).collect();
      expect(orders.map((o) => o.count)).toEqual([2]);
    });
  });
});

describe("Kinder und Hunde", () => {
  test("fahren mit, machen keinen Küchendienst, fahren nicht selbst und sind bei Wer bist du? nicht wählbar", async () => {
    const { t, orga, tripId, carId, as, newUser } = await setup();
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Anna"] });
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Mia"], companion: "kind" });
    await as(orga).mutation(api.standIns.add, { tripId, names: ["Bello"], companion: "hund" });

    const crew = await as(orga).query(api.crew.list, { tripId });
    expect(crew).toMatchObject({ dabei: 2, kinder: 1, hunde: 1 });
    const bello = crew.members.find((m) => m.person.name === "Bello")!;
    expect(bello.companion).toBe("hund");

    // Wer fährt: a seat yes, the wheel no.
    await as(orga).mutation(api.standIns.setCar, { tripId, userId: bello.person.id, carId });
    const rides = await as(orga).query(api.rides.list, { tripId });
    expect(rides.cars[0].passengers.map((p) => p.name)).toContain("Bello");
    expect(rides.candidates.map((c) => c.person.name)).not.toContain("Bello");
    expect(rides.candidates.map((c) => c.person.name)).not.toContain("Mia");
    const otherCar = await t.run((ctx) => ctx.db.insert("cars", { tripId, name: "Kombi", from: "Bern", seats: 4 }));
    await expect(
      as(orga).mutation(api.rides.place, { tripId, userId: bello.person.id, to: { kind: "driver", carId: otherCar } }),
    ).rejects.toThrow("Kinder und Hunde können nicht fahren");

    // Küchendienst: only the people.
    const plan = await as(orga).query(api.roster.plan, { tripId });
    expect(plan.people.map((p) => p.person.name).sort()).toEqual(["Anna", "Orga"]);
    expect(plan.groupSize).toBe(2);

    // Wer bist du?: only Anna.
    const neu = await newUser("neu@x.ch");
    await as(neu).mutation(api.invitations.joinByCode, { code: "ski-26" });
    const prompt = await as(neu).query(api.standIns.claimPrompt, { tripId });
    expect(prompt?.people.map((p) => p.name)).toEqual(["Anna"]);
    const mia = crew.members.find((m) => m.person.name === "Mia")!.person.id;
    await expect(as(neu).mutation(api.standIns.claim, { tripId, userId: mia })).rejects.toThrow();
  });
});

describe("Herde: Orga entfernt Personen", () => {
  test("Gast wird entfernt, sein Auto bleibt mit Fahrer gesucht; nur die Orga sieht Mailadressen", async () => {
    const { t, orga, tripId, as, newUser } = await setup();
    const gast = await newUser("gast@x.ch");
    await as(gast).mutation(api.invitations.joinByCode, { code: "ski-26" });
    await as(gast).mutation(api.standIns.joinAsGuest, { tripId, name: "Gina Gast" });
    const carId = await t.run((ctx) => ctx.db.insert("cars", { tripId, driverId: gast, name: "Ginas Auto", from: "Bern", seats: 4 }));

    const forGuest = await as(gast).query(api.crew.list, { tripId });
    expect(forGuest.members.every((m) => m.email === null)).toBe(true);
    const forOrga = await as(orga).query(api.crew.list, { tripId });
    expect(forOrga.members.find((m) => m.person.id === gast)).toMatchObject({ status: "gast", email: "gast@x.ch" });

    await expect(as(gast).mutation(api.crew.removeMember, { tripId, userId: orga })).rejects.toThrow("Orga");
    await expect(as(orga).mutation(api.crew.removeMember, { tripId, userId: orga })).rejects.toThrow("selbst");
    await as(orga).mutation(api.crew.removeMember, { tripId, userId: gast });

    const after = await as(orga).query(api.crew.list, { tripId });
    expect(after.members.some((m) => m.person.id === gast)).toBe(false);
    await t.run(async (ctx) => {
      expect((await ctx.db.get("cars", carId))?.driverId).toBeUndefined();
      const user = await ctx.db.get("users", gast);
      expect(user).not.toBeNull(); // the account stays
      expect(user?.activeTripId).toBeUndefined();
    });
  });
});
