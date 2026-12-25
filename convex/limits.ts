import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

export const limits = new RateLimiter(components.rateLimiter, {
  openCircle: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 60 },
  tellStory: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 6 },
  // Each helper is a paid Daytona sandbox.
  helperPerCircle: { kind: "fixed window", rate: 3, period: HOUR },
  helperOverall: { kind: "fixed window", rate: 40, period: HOUR },
});
