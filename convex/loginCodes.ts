// Short sign-in codes. The emailed sign-in link only works in the browser that asked for it (that browser
// holds the secret). When the mail opens elsewhere, e.g. in Safari while herda runs as an installed app,
// the person types the 6-digit code from the same mail into herda instead. `redeem` trades it for the
// link's own code, and the app then signs in exactly as if the link had been opened there.
//
// The link's code alone signs nobody in: the auth library also checks the asking browser's secret. So a
// guessed short code gives an attacker nothing they could use, and each code still allows only a few tries.
import { v } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";

const TTL_MS = 10 * 60 * 1000; // same as the link
const MAX_FAILED_ATTEMPTS = 5;

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

/** Store a fresh code for the link sent to `email` and return it, or null if the link has no code. */
export async function issueLoginCode(ctx: MutationCtx, email: string, link: string): Promise<string | null> {
  let emailCode: string | null = null;
  try {
    emailCode = new URL(link).searchParams.get("code");
  } catch {
    return null;
  }
  if (!emailCode) return null;
  const address = normalize(email);
  // Only the newest link works (the browser keeps one secret), so older codes for the address go.
  for await (const old of ctx.db.query("loginCodes").withIndex("by_email", (q) => q.eq("email", address))) {
    await ctx.db.delete("loginCodes", old._id);
  }
  const code = randomCode();
  await ctx.db.insert("loginCodes", { email: address, code, emailCode, expiresAt: Date.now() + TTL_MS, failedAttempts: 0 });
  return code;
}

/** The link's code for a short code from the mail to `email`, or null when it is wrong, used or expired. */
export const redeem = mutation({
  args: { email: v.string(), code: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("loginCodes")
      .withIndex("by_email", (q) => q.eq("email", normalize(args.email)))
      .first();
    if (!row) return null;
    if (row.expiresAt < Date.now()) {
      await ctx.db.delete("loginCodes", row._id);
      return null;
    }
    if (row.code !== args.code.replace(/\D/g, "")) {
      if (row.failedAttempts + 1 >= MAX_FAILED_ATTEMPTS) await ctx.db.delete("loginCodes", row._id);
      else await ctx.db.patch("loginCodes", row._id, { failedAttempts: row.failedAttempts + 1 });
      return null;
    }
    await ctx.db.delete("loginCodes", row._id);
    return row.emailCode;
  },
});
