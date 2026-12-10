// Foto-Galerie — trip module "gallery". Every photo belongs to exactly one trip
// (`tripId`) and can only be uploaded by a member of that trip while it is
// running and the module is on. The gallery agent owns this file; `recent` and `get` are a fixed
// contract used by the Sharepic generator — keep their args/returns stable.
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember, requireWritableMember } from "./lib/access";
import { peopleByIds, vPerson } from "./lib/people";

const vPhotoRef = v.object({ id: v.id("photos"), url: v.string(), caption: v.union(v.string(), v.null()) });

/** Newest photos of a trip (for the Sharepic photo picker). */
export const recent = query({
  args: { tripId: v.id("trips"), limit: v.optional(v.number()) },
  returns: v.array(vPhotoRef),
  handler: async (ctx, { tripId, limit }) => {
    await requireMember(ctx, tripId);
    const photos = await ctx.db
      .query("photos")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .order("desc")
      .take(Math.min(Math.max(limit ?? 24, 1), 60));
    const out = [];
    for (const p of photos) {
      const url = await ctx.storage.getUrl(p.storageId);
      if (url) out.push({ id: p._id, url, caption: p.caption ?? null });
    }
    return out;
  },
});

/** One photo by id, or null if missing / not visible to the caller. */
export const get = query({
  args: { photoId: v.id("photos") },
  returns: v.union(vPhotoRef, v.null()),
  handler: async (ctx, { photoId }) => {
    const p = await ctx.db.get("photos", photoId);
    if (p === null) return null;
    await requireMember(ctx, p.tripId);
    const url = await ctx.storage.getUrl(p.storageId);
    return url ? { id: p._id, url, caption: p.caption ?? null } : null;
  },
});

// ---------------------------------------------------------------------------
// Gallery (upload, list, likes, captions, delete)
// ---------------------------------------------------------------------------

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_CAPTION = 300;
const MAX_LIKES_SCAN = 500;
const MAX_STATS_SCAN = 2000;

function cleanCaption(caption: string | undefined): string | undefined {
  if (caption === undefined) return undefined;
  const t = caption.trim().replace(/\s+/g, " ");
  if (!t) return undefined;
  if (t.length > MAX_CAPTION) throw new ConvexError("Bildtext ist zu lang");
  return t;
}

function cleanDim(n: number | undefined): number | undefined {
  if (n === undefined || !Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n);
}

/** Caller may upload to this trip: writable member and the Galerie module is on. */
async function requireUploadable(ctx: MutationCtx, tripId: Id<"trips">) {
  const m = await requireWritableMember(ctx, tripId);
  if (m.trip.modules.gallery === false) throw new ConvexError("Die Galerie ist für diese Reise ausgeschaltet");
  return m;
}

/** Loads the photo and checks that the caller may write in its (non-archived) trip. */
async function writablePhoto(ctx: MutationCtx, photoId: Id<"photos">) {
  const photo = await ctx.db.get("photos", photoId);
  if (photo === null) throw new ConvexError("Foto nicht gefunden");
  const m = await requireWritableMember(ctx, photo.tripId);
  return { photo, ...m };
}

/** Step 1 of an upload: short-lived URL to POST the (downscaled) image to. */
export const generateUploadUrl = mutation({
  args: { tripId: v.id("trips") },
  returns: v.string(),
  handler: async (ctx, { tripId }) => {
    await requireUploadable(ctx, tripId);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Step 2 of an upload: register the stored file as a photo of the trip. */
export const add = mutation({
  args: {
    tripId: v.id("trips"),
    storageId: v.id("_storage"),
    caption: v.optional(v.string()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    takenAt: v.optional(v.number()),
  },
  returns: v.id("photos"),
  handler: async (ctx, args) => {
    const { userId } = await requireUploadable(ctx, args.tripId);
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (file === null) throw new ConvexError("Upload nicht gefunden. Versuch es nochmal.");
    if (!file.contentType?.startsWith("image/")) throw new ConvexError("Nur Bilder können hochgeladen werden");
    if (file.size > MAX_BYTES) throw new ConvexError("Das Bild ist zu gross (max. 15 MB)");
    const takenAt = args.takenAt !== undefined && Number.isFinite(args.takenAt) && args.takenAt > 0 ? args.takenAt : undefined;
    return await ctx.db.insert("photos", {
      tripId: args.tripId,
      uploadedBy: userId,
      storageId: args.storageId,
      caption: cleanCaption(args.caption),
      width: cleanDim(args.width),
      height: cleanDim(args.height),
      takenAt,
    });
  },
});

const vGalleryPhoto = v.object({
  id: v.id("photos"),
  url: v.string(),
  caption: v.union(v.string(), v.null()),
  width: v.union(v.number(), v.null()),
  height: v.union(v.number(), v.null()),
  takenAt: v.union(v.number(), v.null()),
  createdAt: v.number(),
  uploader: v.union(vPerson, v.null()),
  likes: v.number(),
  likedByMe: v.boolean(),
  canEdit: v.boolean(),
  canDelete: v.boolean(),
});

/** Newest first, paginated; optionally only the photos of one uploader. */
export const list = query({
  args: {
    tripId: v.id("trips"),
    uploadedBy: v.optional(v.id("users")),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(vGalleryPhoto),
  handler: async (ctx, { tripId, uploadedBy, paginationOpts }) => {
    const { userId, trip, membership } = await requireMember(ctx, tripId);
    const result =
      uploadedBy === undefined
        ? await ctx.db
            .query("photos")
            .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
            .order("desc")
            .paginate(paginationOpts)
        : await ctx.db
            .query("photos")
            .withIndex("by_tripId_and_uploadedBy", (q) => q.eq("tripId", tripId).eq("uploadedBy", uploadedBy))
            .order("desc")
            .paginate(paginationOpts);
    const people = await peopleByIds(
      ctx,
      result.page.map((p) => p.uploadedBy),
    );
    const writable = !trip.archived;
    const isOrga = membership.role === "orga";
    const page = [];
    for (const p of result.page) {
      const url = await ctx.storage.getUrl(p.storageId);
      if (url === null) continue;
      const likes = await ctx.db
        .query("photoLikes")
        .withIndex("by_photoId", (q) => q.eq("photoId", p._id))
        .take(MAX_LIKES_SCAN);
      const mine = p.uploadedBy === userId;
      page.push({
        id: p._id,
        url,
        caption: p.caption ?? null,
        width: p.width ?? null,
        height: p.height ?? null,
        takenAt: p.takenAt ?? null,
        createdAt: p._creationTime,
        uploader: people.get(p.uploadedBy) ?? null,
        likes: likes.length,
        likedByMe: likes.some((l) => l.userId === userId),
        canEdit: writable && mine,
        canDelete: writable && (mine || isOrga),
      });
    }
    return { ...result, page };
  },
});

/** Photo count overall and per uploader (for the filter chips). Bounded scan. */
export const stats = query({
  args: { tripId: v.id("trips") },
  returns: v.object({
    total: v.number(),
    capped: v.boolean(),
    uploaders: v.array(v.object({ person: vPerson, count: v.number() })),
  }),
  handler: async (ctx, { tripId }) => {
    await requireMember(ctx, tripId);
    const photos = await ctx.db
      .query("photos")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId))
      .take(MAX_STATS_SCAN);
    const counts = new Map<Id<"users">, number>();
    for (const p of photos) counts.set(p.uploadedBy, (counts.get(p.uploadedBy) ?? 0) + 1);
    const people = await peopleByIds(ctx, [...counts.keys()]);
    const uploaders = [];
    for (const [id, count] of counts) {
      const person = people.get(id);
      if (person) uploaders.push({ person, count });
    }
    uploaders.sort((a, b) => b.count - a.count || a.person.name.localeCompare(b.person.name));
    return { total: photos.length, capped: photos.length >= MAX_STATS_SCAN, uploaders };
  },
});

/** Change the caption (uploader only). Empty text removes it. */
export const setCaption = mutation({
  args: { photoId: v.id("photos"), caption: v.string() },
  returns: v.null(),
  handler: async (ctx, { photoId, caption }) => {
    const { photo, userId } = await writablePhoto(ctx, photoId);
    if (photo.uploadedBy !== userId) throw new ConvexError("Nur wer das Foto hochgeladen hat, kann den Text ändern");
    await ctx.db.patch("photos", photoId, { caption: cleanCaption(caption) });
    return null;
  },
});

/** Heart / un-heart. Returns whether the caller now likes the photo. */
export const toggleLike = mutation({
  args: { photoId: v.id("photos") },
  returns: v.boolean(),
  handler: async (ctx, { photoId }) => {
    const { photo, userId } = await writablePhoto(ctx, photoId);
    const existing = await ctx.db
      .query("photoLikes")
      .withIndex("by_photoId_and_userId", (q) => q.eq("photoId", photoId).eq("userId", userId))
      .first();
    if (existing) {
      await ctx.db.delete("photoLikes", existing._id);
      return false;
    }
    await ctx.db.insert("photoLikes", { photoId, tripId: photo.tripId, userId });
    return true;
  },
});

/** Delete a photo (uploader or Orga-Team): removes likes, the file and the entry. */
export const remove = mutation({
  args: { photoId: v.id("photos") },
  returns: v.null(),
  handler: async (ctx, { photoId }) => {
    const { photo, userId, membership } = await writablePhoto(ctx, photoId);
    if (photo.uploadedBy !== userId && membership.role !== "orga") {
      throw new ConvexError("Nur wer das Foto hochgeladen hat oder das Orga-Team kann es löschen");
    }
    const likes = await ctx.db
      .query("photoLikes")
      .withIndex("by_photoId", (q) => q.eq("photoId", photoId))
      .take(4000);
    for (const l of likes) await ctx.db.delete("photoLikes", l._id);
    await ctx.storage.delete(photo.storageId);
    await ctx.db.delete("photos", photoId);
    return null;
  },
});
