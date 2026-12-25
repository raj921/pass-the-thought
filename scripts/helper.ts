/** A circle member with no screen. Runs in a Daytona sandbox, started by convex/helpers.ts. */
import { runNode } from "../src/lib/node.ts";

const { CONVEX_URL, SITE_URL, CIRCLE } = process.env;
if (!CONVEX_URL || !SITE_URL || !CIRCLE) throw new Error("CONVEX_URL, SITE_URL and CIRCLE are required");

runNode({
  convexUrl: CONVEX_URL,
  siteUrl: SITE_URL,
  code: CIRCLE,
  name: "Helper",
  kind: "helper",
  onEvent: (e) => console.log(e.type, e.type === "error" ? e.error.message : ""),
});
