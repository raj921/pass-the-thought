import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "edge-runtime", include: ["{src,convex}/**/*.test.ts"], testTimeout: 60_000 },
});
