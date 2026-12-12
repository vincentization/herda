/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as authMail from "../authMail.js";
import type * as badges from "../badges.js";
import type * as beerpong from "../beerpong.js";
import type * as bring from "../bring.js";
import type * as crew from "../crew.js";
import type * as crons from "../crons.js";
import type * as friends from "../friends.js";
import type * as groceries from "../groceries.js";
import type * as inbox from "../inbox.js";
import type * as invitations from "../invitations.js";
import type * as loginCodes from "../loginCodes.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_env from "../lib/env.js";
import type * as lib_mail from "../lib/mail.js";
import type * as lib_needs from "../lib/needs.js";
import type * as lib_people from "../lib/people.js";
import type * as lib_placeholders from "../lib/placeholders.js";
import type * as lib_recipeFormat from "../lib/recipeFormat.js";
import type * as overview from "../overview.js";
import type * as photos from "../photos.js";
import type * as profile from "../profile.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as recipes from "../recipes.js";
import type * as rides from "../rides.js";
import type * as roster from "../roster.js";
import type * as seed from "../seed.js";
import type * as standIns from "../standIns.js";
import type * as stay from "../stay.js";
import type * as trips from "../trips.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  auth: typeof auth;
  authMail: typeof authMail;
  badges: typeof badges;
  beerpong: typeof beerpong;
  bring: typeof bring;
  crew: typeof crew;
  crons: typeof crons;
  friends: typeof friends;
  groceries: typeof groceries;
  inbox: typeof inbox;
  invitations: typeof invitations;
  loginCodes: typeof loginCodes;
  "lib/access": typeof lib_access;
  "lib/env": typeof lib_env;
  "lib/mail": typeof lib_mail;
  "lib/needs": typeof lib_needs;
  "lib/people": typeof lib_people;
  "lib/placeholders": typeof lib_placeholders;
  "lib/recipeFormat": typeof lib_recipeFormat;
  overview: typeof overview;
  photos: typeof photos;
  profile: typeof profile;
  push: typeof push;
  pushNode: typeof pushNode;
  recipes: typeof recipes;
  rides: typeof rides;
  roster: typeof roster;
  seed: typeof seed;
  standIns: typeof standIns;
  stay: typeof stay;
  trips: typeof trips;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authEmail: import("@convex-dev/auth/components/email/_generated/component.js").ComponentApi<"authEmail">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
