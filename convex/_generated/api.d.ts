/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as appwriteAuth from "../appwriteAuth.js";
import type * as canva from "../canva.js";
import type * as desktopReleases from "../desktopReleases.js";
import type * as desktopUpdates from "../desktopUpdates.js";
import type * as documents from "../documents.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as issues from "../issues.js";
import type * as lib_appwrite_auth from "../lib/appwrite_auth.js";
import type * as lib_appwrite_jwks from "../lib/appwrite_jwks.js";
import type * as lib_canva from "../lib/canva.js";
import type * as lib_desktop_release from "../lib/desktop_release.js";
import type * as lib_github_releases from "../lib/github_releases.js";
import type * as lib_member_access from "../lib/member_access.js";
import type * as lib_profile from "../lib/profile.js";
import type * as types_desktop_release from "../types/desktop_release.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  appwriteAuth: typeof appwriteAuth;
  canva: typeof canva;
  desktopReleases: typeof desktopReleases;
  desktopUpdates: typeof desktopUpdates;
  documents: typeof documents;
  health: typeof health;
  http: typeof http;
  issues: typeof issues;
  "lib/appwrite_auth": typeof lib_appwrite_auth;
  "lib/appwrite_jwks": typeof lib_appwrite_jwks;
  "lib/canva": typeof lib_canva;
  "lib/desktop_release": typeof lib_desktop_release;
  "lib/github_releases": typeof lib_github_releases;
  "lib/member_access": typeof lib_member_access;
  "lib/profile": typeof lib_profile;
  "types/desktop_release": typeof types_desktop_release;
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

export declare const components: {};
