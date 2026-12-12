/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

vi.mock("@convex-dev/auth/server", async (orig) => ({
  ...(await orig<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject.split("|")[0] ?? null,
}));

const TODAY = "2026-12-12";

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const me = await ctx.db.insert("users", { name: "Mia", email: "mia@x.ch" });
    const maya = await ctx.db.insert("users", { name: "Maya", email: "maya@x.ch" });
    const tripId = await ctx.db.insert("trips", {
      name: "Skiwoche",
      short: "Ski",
      startDate: "2026-12-19",
      endDate: "2026-12-26",
      joinCode: "ski-26",
      archived: false,
      modules: { rides: true, groceries: true, packing: true, roster: false, stay: true, crew: true },
      createdBy: me,
    });
    await ctx.db.insert("memberships", { tripId, userId: me, role: "orga", status: "dabei" });
    await ctx.db.insert("memberships", { tripId, userId: maya, role: "member", status: "dabei" });
    await ctx.db.patch("users", me, { activeTripId: tripId });
    // An open bed and an unclaimed item: two tasks.
    await ctx.db.insert("rooms", { tripId, name: "Gipfel", beds: "Etagenbett", capacity: 2 });
    const categoryId = await ctx.db.insert("bringCategories", { tripId, name: "Küche" });
    await ctx.db.insert("bringItems", { tripId, categoryId, name: "Grill" });
    return { me, maya, tripId };
  });
  const as = (userId: Id<"users">) => t.withIdentity({ subject: `${userId}|session` });
  return { t, ...ids, as };
}

describe("Neuigkeiten", () => {
  test("Glocke zählt offene Aufgaben und ungelesenes Gruscheln", async () => {
    const { t, me, maya, tripId, as } = await setup();
    expect(await as(me).query(api.inbox.count, { tripId, today: TODAY })).toBe(2);

    await as(maya).mutation(api.friends.gruscheln, { userId: me });
    expect(await as(me).query(api.inbox.count, { tripId, today: TODAY })).toBe(3);
    expect(await t.query(internal.inbox.badgeFor, { userId: me, today: TODAY })).toBe(3);

    const list = await as(me).query(api.inbox.list, { tripId, today: TODAY });
    expect(list.needs).toEqual({ bed: true, openGroupItem: "Grill", rollsFor: null });
    expect(list.news.map((n) => [n.from.name, n.unread])).toEqual([["Maya", true]]);

    // "Alle gelesen": news read, tasks stay until done.
    await as(me).mutation(api.inbox.markAllRead, {});
    expect(await as(me).query(api.inbox.count, { tripId, today: TODAY })).toBe(2);
    const after = await as(me).query(api.inbox.list, { tripId, today: TODAY });
    expect(after.news.map((n) => n.unread)).toEqual([false]);
  });

  test("Ohne Reise oder als Fremde: nur eigene Neuigkeiten, keine Aufgaben", async () => {
    const { t, tripId, as } = await setup();
    const stranger = await t.run((ctx) => ctx.db.insert("users", { name: "Fremd", email: "f@x.ch" }));
    expect(await as(stranger).query(api.inbox.count, { tripId, today: TODAY })).toBe(0);
    expect(await as(stranger).query(api.inbox.count, { today: TODAY })).toBe(0);
  });

  test("Nach der Reise keine Aufgaben mehr", async () => {
    const { me, tripId, as } = await setup();
    expect(await as(me).query(api.inbox.count, { tripId, today: "2027-01-05" })).toBe(0);
  });
});
