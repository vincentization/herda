import { query } from "./_generated/server";

// Next upcoming trip (or the one currently running), for the home screen countdown.
export const next = query({
  args: {},
  handler: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    const trips = await ctx.db.query("trips").withIndex("by_startDate").collect();
    return trips.find((t) => t.endDate >= today) ?? null;
  },
});
