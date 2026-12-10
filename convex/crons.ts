import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Brötchen reminder: checked hourly, sent at 20 Uhr Zurich time (see convex/pushNode.ts).
crons.hourly("broetchen-erinnerung", { minuteUTC: 0 }, internal.pushNode.sendRollReminders, {});

export default crons;
