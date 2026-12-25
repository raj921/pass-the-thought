import { ConvexError, v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { env, mutation, query } from "./_generated/server";
import { limits } from "./limits";
import { membersOf } from "./ring";

// No 0/O, 1/I/L or vowels: easy to read off a projector, and never spells a word.
const LETTERS = "BCDFGHJKMNPQRSTVWXZ";

const find = (ctx: Pick<MutationCtx, "db">, code: string) =>
  ctx.db.query("circles").withIndex("by_code", (q) => q.eq("code", code)).unique();

export const open = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const { ok } = await limits.limit(ctx, "openCircle");
    if (!ok) throw new ConvexError("Lots of circles are opening right now. Try again in a minute.");
    for (;;) {
      const code = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
      if (await find(ctx, code)) continue;
      await ctx.db.insert("circles", { code, epoch: 0 });
      return code;
    }
  },
});

/** Everything a screen needs that changes when people or words do. The baton moves too often to be here. */
export const view = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const circle = await ctx.db.query("circles").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (!circle) return null;
    const members = await membersOf(ctx, circle._id);
    const story = circle.storyId ? await ctx.db.get("stories", circle.storyId) : null;
    return {
      id: circle._id,
      helpers: env.DAYTONA_API_KEY !== undefined && env.SITE_URL !== undefined,
      members: members.map(({ _id, name, kind, part }) => ({ id: _id, name, kind, part })),
      story: story && {
        id: story._id,
        opener: story.opener,
        pieces: story.pieces,
        status: story.status,
        passes: story.passes,
        heals: story.heals,
      },
    };
  },
});

export const baton = query({
  args: { circleId: v.id("circles") },
  handler: async (ctx, { circleId }) => {
    const baton = await ctx.db
      .query("batons").withIndex("by_circle", (q) => q.eq("circleId", circleId)).unique();
    return baton && { holder: baton.holder, stage: baton.stage, hop: baton.hop };
  },
});
