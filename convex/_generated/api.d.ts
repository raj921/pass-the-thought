/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as circles from "../circles.js";
import type * as crons from "../crons.js";
import type * as helperLimits from "../helperLimits.js";
import type * as helpers from "../helpers.js";
import type * as http from "../http.js";
import type * as limits from "../limits.js";
import type * as members from "../members.js";
import type * as ring from "../ring.js";
import type * as stories from "../stories.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  circles: typeof circles;
  crons: typeof crons;
  helperLimits: typeof helperLimits;
  helpers: typeof helpers;
  http: typeof http;
  limits: typeof limits;
  members: typeof members;
  ring: typeof ring;
  stories: typeof stories;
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
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
