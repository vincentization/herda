import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember, requireOrga, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson, type Person } from "./lib/people";
import { vLinen } from "./schema";

const nullableString = v.union(v.string(), v.null());
const nullableLinen = v.union(vLinen, v.null());

/** Trim; empty → undefined. Throws when too long. */
function clean(value: string, max: number, label: string): string | undefined {
  const s = value.trim();
  if (s.length > max) throw new ConvexError(`${label} ist zu lang (max. ${max} Zeichen)`);
  return s === "" ? undefined : s;
}

/** A web address: "airbnb.ch/rooms/1" becomes "https://airbnb.ch/rooms/1"; anything else is refused. */
function cleanLink(value: string): string | undefined {
  const s = clean(value, 500, "Link");
  if (!s) return undefined;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".")) throw new Error("no domain");
    return url.toString();
  } catch {
    throw new ConvexError("Das ist kein gültiger Link");
  }
}

/** Orga of a trip that is not archived. */
async function requireWritableOrga(ctx: MutationCtx, tripId: Id<"trips">) {
  const m = await requireOrga(ctx, tripId);
  if (m.trip.archived) throw new ConvexError("Frühere Reise. Listen sind nur lesbar.");
  return m;
}

/** Unterkunft: stay info + rooms with who sleeps where. */
export const get = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    stay: v.object({
      name: nullableString,
      summary: nullableString,
      address: nullableString,
      link: nullableString,
      checkIn: nullableString,
      checkOut: nullableString,
      wifiName: nullableString,
      wifiPassword: nullableString,
      keybox: nullableString,
      host: nullableString,
      houseRules: v.array(v.string()),
      towels: nullableLinen,
      bedding: nullableLinen,
    }),
    rooms: v.array(
      v.object({
        id: v.id("rooms"),
        name: v.string(),
        beds: v.string(),
        capacity: v.number(),
        occupants: v.array(vPerson),
      }),
    ),
    myRoomId: v.union(v.id("rooms"), v.null()),
  }),
  handler: async (ctx, { tripId }) => {
    const { userId, trip } = await requireMember(ctx, tripId);
    const s = trip.stay ?? {};
    const roomDocs = await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(100);
    const bedsByRoom = new Map<Id<"rooms">, Id<"users">[]>();
    const allIds: Id<"users">[] = [];
    for (const r of roomDocs) {
      const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", r._id)).take(50);
      const ids = beds.map((b) => b.userId);
      bedsByRoom.set(r._id, ids);
      allIds.push(...ids);
    }
    const people = await peopleByIds(ctx, allIds);
    let myRoomId: Id<"rooms"> | null = null;
    const rooms = roomDocs.map((r) => {
      const ids = bedsByRoom.get(r._id) ?? [];
      if (ids.includes(userId)) myRoomId = r._id;
      return {
        id: r._id,
        name: r.name,
        beds: r.beds,
        capacity: r.capacity,
        occupants: ids.map((id) => people.get(id)).filter((p): p is Person => !!p),
      };
    });
    return {
      stay: {
        name: s.name ?? null,
        summary: s.summary ?? null,
        address: s.address ?? null,
        link: s.link ?? null,
        checkIn: s.checkIn ?? null,
        checkOut: s.checkOut ?? null,
        wifiName: s.wifiName ?? null,
        wifiPassword: s.wifiPassword ?? null,
        keybox: s.keybox ?? null,
        host: s.host ?? null,
        houseRules: s.houseRules ?? [],
        towels: s.towels ?? null,
        bedding: s.bedding ?? null,
      },
      rooms,
      myRoomId,
    };
  },
});

/** Take a free bed in a room (moves the caller out of any other room). */
export const takeBed = mutation({
  args: { roomId: v.id("rooms") },
  returns: v.null(),
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get("rooms", roomId);
    if (!room) throw new ConvexError("Zimmer nicht gefunden");
    const { userId } = await requireWritableMember(ctx, room.tripId);
    const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).take(50);
    if (beds.some((b) => b.userId === userId)) return null;
    if (beds.length >= room.capacity) throw new ConvexError("Dieses Zimmer ist schon voll");
    const mine = await ctx.db
      .query("roomBeds")
      .withIndex("by_tripId_and_userId", (q) => q.eq("tripId", room.tripId).eq("userId", userId))
      .take(10);
    for (const b of mine) await ctx.db.delete("roomBeds", b._id);
    await ctx.db.insert("roomBeds", { tripId: room.tripId, roomId, userId });
    return null;
  },
});

/** Orga: edit the stay info. Empty strings clear a field; house rules one per entry. */
export const update = mutation({
  args: {
    tripId: v.id("trips"),
    name: v.string(),
    summary: v.string(),
    address: v.string(),
    // Optional so an older open client that doesn't know the field keeps the stored link.
    link: v.optional(v.string()),
    checkIn: v.string(),
    checkOut: v.string(),
    wifiName: v.string(),
    wifiPassword: v.string(),
    keybox: v.string(),
    host: v.string(),
    houseRules: v.array(v.string()),
    towels: nullableLinen,
    bedding: nullableLinen,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { trip } = await requireWritableOrga(ctx, args.tripId);
    if (args.houseRules.length > 30) throw new ConvexError("Zu viele Hausregeln (max. 30)");
    const houseRules = args.houseRules.map((r) => clean(r, 200, "Hausregel")).filter((r): r is string => !!r);
    await ctx.db.patch("trips", args.tripId, {
      stay: {
        name: clean(args.name, 60, "Name"),
        summary: clean(args.summary, 120, "Kurzbeschreibung"),
        address: clean(args.address, 160, "Adresse"),
        link: args.link === undefined ? trip.stay?.link : cleanLink(args.link),
        checkIn: clean(args.checkIn, 40, "Check-in"),
        checkOut: clean(args.checkOut, 40, "Check-out"),
        wifiName: clean(args.wifiName, 60, "WLAN"),
        wifiPassword: clean(args.wifiPassword, 60, "Passwort"),
        keybox: clean(args.keybox, 120, "Schlüsselbox"),
        host: clean(args.host, 120, "Gastgeber"),
        houseRules: houseRules.length ? houseRules : undefined,
        towels: args.towels ?? undefined,
        bedding: args.bedding ?? undefined,
      },
    });
    return null;
  },
});

/** Orga: add a room. */
export const addRoom = mutation({
  args: { tripId: v.id("trips"), name: v.string(), beds: v.string(), capacity: v.number() },
  returns: v.id("rooms"),
  handler: async (ctx, args) => {
    await requireWritableOrga(ctx, args.tripId);
    const name = clean(args.name, 40, "Zimmername");
    if (!name) throw new ConvexError("Bitte gib dem Zimmer einen Namen");
    const beds = clean(args.beds, 80, "Betten") ?? "";
    if (!Number.isInteger(args.capacity) || args.capacity < 1 || args.capacity > 20) throw new ConvexError("Schlafplätze: 1 bis 20");
    const existing = await ctx.db.query("rooms").withIndex("by_tripId", (q) => q.eq("tripId", args.tripId)).take(100);
    if (existing.length >= 50) throw new ConvexError("Zu viele Zimmer");
    return await ctx.db.insert("rooms", { tripId: args.tripId, name, beds, capacity: args.capacity });
  },
});

/** Orga: remove a room and free its beds. */
export const removeRoom = mutation({
  args: { roomId: v.id("rooms") },
  returns: v.null(),
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get("rooms", roomId);
    if (!room) return null;
    await requireWritableOrga(ctx, room.tripId);
    const beds = await ctx.db.query("roomBeds").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).take(100);
    for (const b of beds) await ctx.db.delete("roomBeds", b._id);
    await ctx.db.delete("rooms", roomId);
    return null;
  },
});
