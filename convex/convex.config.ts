import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    DAYTONA_API_KEY: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
  },
});
app.use(rateLimiter);

export default app;
