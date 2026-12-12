/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { issueLoginCode } from "./loginCodes";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const LINK = "https://herda.test/anmelden/link?code=LONG-LINK-CODE";

describe("loginCodes", () => {
  test("the code from the mail gives the link's code once", async () => {
    const t = convexTest(schema, modules);
    const code = await t.run((ctx) => issueLoginCode(ctx, "Nina@Beispiel.ch", LINK));
    expect(code).toMatch(/^\d{6}$/);
    expect(await t.mutation(api.loginCodes.redeem, { email: " nina@beispiel.ch", code: `${code!.slice(0, 3)} ${code!.slice(3)}` })).toBe("LONG-LINK-CODE");
    expect(await t.mutation(api.loginCodes.redeem, { email: "nina@beispiel.ch", code: code! })).toBeNull();
  });

  test("a new mail replaces the old code", async () => {
    const t = convexTest(schema, modules);
    const first = await t.run((ctx) => issueLoginCode(ctx, "nina@beispiel.ch", LINK));
    const second = await t.run((ctx) => issueLoginCode(ctx, "nina@beispiel.ch", LINK.replace("LONG", "NEW")));
    if (first !== second) expect(await t.mutation(api.loginCodes.redeem, { email: "nina@beispiel.ch", code: first! })).toBeNull();
    expect(await t.mutation(api.loginCodes.redeem, { email: "nina@beispiel.ch", code: second! })).toBe("NEW-LINK-CODE");
  });

  test("five wrong tries use the code up", async () => {
    const t = convexTest(schema, modules);
    const code = await t.run((ctx) => issueLoginCode(ctx, "nina@beispiel.ch", LINK));
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect(await t.mutation(api.loginCodes.redeem, { email: "nina@beispiel.ch", code: wrong })).toBeNull();
    expect(await t.mutation(api.loginCodes.redeem, { email: "nina@beispiel.ch", code: code! })).toBeNull();
  });
});
