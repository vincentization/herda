"use node";
// Sends Web-Push notifications (needs Node for the `web-push` library).
// Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, optional VAPID_SUBJECT (mailto: or https: contact,
// defaults to SITE_URL).
import { v } from "convex/values";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { SITE_URL } from "./lib/env";

/** Trips happen in Switzerland: "20 Uhr" means Zurich time, summer or winter. */
const TIME_ZONE = "Europe/Zurich";
const REMIND_HOUR = 20;

/** ISO day and hour of `now` in TIME_ZONE. */
function zurichNow(now: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}


// Kept here (not from lib/needs) so the Node bundle doesn't pull in the query modules.
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

type Target = { endpoint: string; p256dh: string; auth: string; badge?: number };

/** Sets the VAPID details; false (with a warning) when push is not configured. */
function configure(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.warn("Web-Push nicht eingerichtet: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY fehlen.");
    return false;
  }
  // The subject must be https: or mailto:. Local dev runs on http://localhost, which push
  // services reject, so fall back to https://localhost there (fine for Chrome, not for Safari).
  const subject = process.env.VAPID_SUBJECT ?? (SITE_URL.startsWith("https:") ? SITE_URL : "https://localhost");
  setVapidDetails(subject, publicKey, privateKey);
  return true;
}

type Notification = { title: string; body: string; url: string; tag: string };

/**
 * Sends `notification` to every target, with the target's app badge number if known;
 * drops subscriptions the push service reports as gone.
 */
async function deliver(ctx: ActionCtx, targets: Target[], notification: Notification, ttl: number): Promise<number> {
  let sent = 0;
  for (const t of targets) {
    const payload = JSON.stringify(t.badge === undefined ? notification : { ...notification, badge: t.badge });
    try {
      await sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: ttl });
      sent++;
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
        await ctx.runMutation(internal.push.removeEndpoint, { endpoint: t.endpoint });
      } else {
        console.error("Push fehlgeschlagen", e);
      }
    }
  }
  return sent;
}

/** One notification to all devices of one user (Gruscheln). */
export const sendToUser = internalAction({
  args: { userId: v.id("users"), title: v.string(), body: v.string(), url: v.string(), tag: v.string() },
  returns: v.number(),
  handler: async (ctx, { userId, ...notification }): Promise<number> => {
    if (!configure()) return 0;
    const targets: Target[] = await ctx.runQuery(internal.push.userTargets, { userId });
    const badge: number = await ctx.runQuery(internal.inbox.badgeFor, { userId, today: zurichNow(new Date()).date });
    return await deliver(ctx, targets.map((t) => ({ ...t, badge })), notification, 24 * 60 * 60);
  },
});

/**
 * Runs every hour (convex/crons.ts) and acts only at 20 Uhr Zurich time, so daylight saving
 * needs no second schedule. `force` skips the hour check (for trying it out).
 */
export const sendRollReminders = internalAction({
  args: { force: v.optional(v.boolean()) },
  returns: v.number(),
  handler: async (ctx, { force }): Promise<number> => {
    const { date, hour } = zurichNow(new Date());
    if (!force && hour !== REMIND_HOUR) return 0;
    if (!configure()) return 0;

    const targets: Target[] = await ctx.runQuery(internal.push.rollReminderTargets, { tomorrow: addDays(date, 1) });
    const notification = {
      title: "Brötchen für morgen?",
      body: "Sag kurz, wie viele Brötchen du zum Frühstück möchtest.",
      url: "/?broetchen",
      tag: "broetchen",
    };
    return await deliver(ctx, targets, notification, 4 * 60 * 60);
  },
});
