/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

vi.mock("@convex-dev/auth/server", async (orig) => ({
  ...(await orig<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject.split("|")[0] ?? null,
}));

const TODAY = "2026-12-12";
const modulesOn = { rides: true, groceries: true, packing: true, roster: true, stay: true, crew: true };

describe("Abzeichen", () => {
  test("zählt Reisen, Fahrten, Dienste, Listen, Fotos und Beerpong", async () => {
    const t = convexTest(schema, modules);
    const me = await t.run(async (ctx) => {
      const me = await ctx.db.insert("users", { name: "Mia" });
      const other = await ctx.db.insert("users", { name: "Maya" });
      const past = await ctx.db.insert("trips", {
        name: "Seehaus", short: "See", startDate: "2026-08-14", endDate: "2026-08-17",
        joinCode: "see-26", archived: true, modules: modulesOn, createdBy: me,
      });
      const future = await ctx.db.insert("trips", {
        name: "Skiwoche", short: "Ski", startDate: "2026-12-19", endDate: "2026-12-26",
        joinCode: "ski-26", archived: false, modules: modulesOn, createdBy: me,
      });
      await ctx.db.insert("memberships", { tripId: past, userId: me, role: "orga", status: "dabei" });
      await ctx.db.insert("memberships", { tripId: future, userId: me, role: "orga", status: "dabei" });

      // Fahrer on the past trip; the future trip's car doesn't count yet.
      await ctx.db.insert("cars", { tripId: past, driverId: me, name: "Golf", from: "Berlin", seats: 4 });
      await ctx.db.insert("cars", { tripId: future, driverId: me, name: "Golf", from: "Berlin", seats: 4 });

      // Two Frühstücke and one Abendessen done; a future one doesn't count.
      const meal = (tripId: Id<"trips">, date: string, slot: "fruehstueck" | "abend") =>
        ctx.db.insert("mealSlots", { tripId, date, slot, cooks: 1, hidden: false, dutyRequired: true, helpers: 1 });
      for (const [tripId, date, slot] of [
        [past, "2026-08-15", "fruehstueck"],
        [past, "2026-08-16", "fruehstueck"],
        [past, "2026-08-15", "abend"],
        [future, "2026-12-20", "fruehstueck"],
      ] as const) {
        const mealId = await meal(tripId, date, slot);
        await ctx.db.insert("mealShifts", { tripId, mealId, role: "koch", userId: me });
      }

      // Listen: 6 added + 4 of them checked by me, one checked by someone else.
      for (let i = 0; i < 6; i++) {
        await ctx.db.insert("groceryItems", { tripId: past, group: "Frühstück", name: `Ding ${i}`, done: i < 5, checkedBy: i < 4 ? me : i === 4 ? other : undefined, createdBy: me });
      }

      // Beerpong: 5 games, 2 won.
      const p = await ctx.db.insert("beerpongPlayers", { name: "Mia", nameKey: "mia", games: 5, createdBy: me, userId: me });
      const q = await ctx.db.insert("beerpongPlayers", { name: "Maya", nameKey: "maya", games: 5, createdBy: me });
      const tournamentId = await ctx.db.insert("beerpongTournaments", { name: "Cup", status: "done", createdBy: me });
      for (const winner of ["A", "A", "B", "B", "B"] as const) {
        await ctx.db.insert("beerpongMatches", { tournamentId, teamA: [p], teamB: [q], winner, cupsLeft: 2, createdBy: me });
      }
      return me;
    });

    const badges = await t.withIdentity({ subject: `${me}|s` }).query(api.badges.mine, { today: TODAY });
    const by = Object.fromEntries(badges.map((b) => [b.key, b]));
    expect(by.reisen.level).toBe(1);
    expect(by.reisen.next).toMatchObject({ name: "Herdentier", have: 1, need: 5 });
    expect(by.fahrer.level).toBe(1);
    expect(by.fruehstueck).toMatchObject({ level: 1, name: "Kaffeekocher" });
    expect(by.kueche.level).toBe(0);
    expect(by.kueche.next).toMatchObject({ have: 1, need: 2, unit: "Küchendienste" });
    expect(by.listen.level).toBe(1); // 6 added + 4 checked = 10
    expect(by.beerpong.level).toBe(1); // 5 games
    expect(by.beerpong.next).toMatchObject({ name: "Becherschreck", have: 2, unit: "Siege" });
    expect(by.fotos.level).toBe(0);
  });
});
