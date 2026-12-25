"use node";

import { Daytona } from "@daytona/sdk";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env } from "./_generated/server";

const LIFETIME_SECONDS = 900;

/** Start a Daytona sandbox that joins the circle as one more pair of hands, running the same code a phone does. */
export const summon = action({
  args: { memberId: v.id("members"), secret: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!env.DAYTONA_API_KEY || !env.SITE_URL) throw new ConvexError("Helpers aren't set up here.");
    const code: string = await ctx.runMutation(internal.helperLimits.reserve, args);
    const daytona = new Daytona({ apiKey: env.DAYTONA_API_KEY });
    try {
      await daytona.v2.images.pull("node:22-slim", { name: "pass-the-thought-node" });
      const sandbox = await daytona.v2.create("pass-the-thought-node", {
        waitSeconds: 60,
        // The sandbox deletes itself, so a forgotten helper can't run up a bill.
        lifecyclePolicy: { timeoutSeconds: LIFETIME_SECONDS, onTimeout: "delete" },
      });
      if (sandbox.state !== "started") await sandbox.wait();
      const script = await fetch(`${env.SITE_URL}/helper.mjs`);
      if (!script.ok) throw new Error(`helper.mjs: HTTP ${script.status}`);
      await sandbox.fs.writeText("/tmp/helper.mjs", await script.text());
      await sandbox.process.start("node /tmp/helper.mjs", {
        env: { CIRCLE: code, SITE_URL: env.SITE_URL, CONVEX_URL: process.env.CONVEX_CLOUD_URL! },
      });
    } catch (error) {
      console.error("helper failed", error);
      throw new ConvexError("The helper couldn't get here. Try again in a minute.");
    } finally {
      await daytona.close();
    }
    return null;
  },
});

