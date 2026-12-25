import { ConvexError, v } from "convex/values";
import { DIM, MAX_TOKENS } from "../src/lib/model";
import { BOS, EOS } from "../src/lib/tokenizer";
import { SPEAK, holds } from "../src/lib/parts";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { limits } from "./limits";
import { STALE_MS } from "./members";
import { dropThought, handOver, memberFor, membersOf, remove, requireMember, reshare, restart } from "./ring";

export const OPENER_MAX = 80;
// Stop at the first sentence that ends after SETTLE pieces, or cut it off at LIMIT.
const SETTLE = 55;
const LIMIT = 90;
const WATCH_MS = 2_000;
const STUCK_MS = 25_000;
const me = { memberId: v.id("members"), secret: v.string() };

async function allow(ctx: MutationCtx, circleId: Id<"circles">) {
  const { ok } = await limits.limit(ctx, "tellStory", { key: circleId });
  if (!ok) throw new ConvexError("Give the circle a few seconds to catch its breath.");
}

export const begin = mutation({
  args: { ...me, opener: v.string() },
  returns: v.null(),
  handler: async (ctx, { memberId, secret, opener }) => {
    const { circle } = await requireMember(ctx, memberId, secret);
    const text = opener.trim().replace(/\s+/g, " ");
    if (!text || text.length > OPENER_MAX) throw new ConvexError(`Start with 1 to ${OPENER_MAX} characters.`);
    const current = circle.storyId && (await ctx.db.get("stories", circle.storyId));
    if (current && current.status === "telling") throw new ConvexError("A story is already being told.");
    await allow(ctx, circle._id);
    const storyId = await ctx.db.insert("stories", {
      circleId: circle._id,
      opener: text,
      seed: Math.floor(Math.random() * 2 ** 31),
      tokens: [],
      pieces: [],
      status: "telling",
      passes: 0,
      heals: 0,
    });
    await ctx.db.patch("circles", circle._id, { storyId });
    await restart(ctx, circle._id);
    await ctx.scheduler.runAfter(WATCH_MS, internal.stories.watch, { storyId });
    return null;
  },
});

/** The thought, if I'm the one holding it. */
export const mine = query({
  args: me,
  handler: async (ctx, { memberId, secret }) => {
    const member = await memberFor(ctx, memberId, secret);
    if (!member?.part) return null;
    const thought = await ctx.db
      .query("thoughts").withIndex("by_holder", (q) => q.eq("holder", memberId)).unique();
    if (!thought) return null;
    const { epoch, hop, stage, start, data } = thought;
    // Only the voice needs the words, and only to rebuild a thought from nothing or to roll for the next one.
    let voice = null;
    if (stage === 0 || stage === SPEAK) {
      const circle = await ctx.db.get("circles", member.circleId);
      const story = circle?.storyId ? await ctx.db.get("stories", circle.storyId) : null;
      if (story) voice = { opener: story.opener, tokens: stage === 0 ? story.tokens : [], seed: story.seed };
    }
    return { part: member.part, epoch, hop, stage, start, data, voice };
  },
});

const option = v.object({ token: v.number(), text: v.string(), p: v.number() });

/** Hand the thought on. Late or repeated passes change nothing, so devices can retry safely. */
export const pass = mutation({
  args: {
    ...me,
    epoch: v.number(),
    hop: v.number(),
    word: v.optional(v.object({ token: v.number(), text: v.string(), options: v.array(option) })),
    stage: v.number(),
    start: v.number(),
    data: v.bytes(),
  },
  returns: v.union(v.literal("passed"), v.literal("late")),
  handler: async (ctx, { memberId, secret, epoch, hop, word, stage, start, data }) => {
    const member = await memberFor(ctx, memberId, secret);
    if (!member?.part) return "late";
    const thought = await ctx.db
      .query("thoughts").withIndex("by_holder", (q) => q.eq("holder", memberId)).unique();
    if (!thought || thought.epoch !== epoch || thought.hop !== hop) return "late";
    const circle = (await ctx.db.get("circles", member.circleId))!;
    const story = circle.storyId && (await ctx.db.get("stories", circle.storyId));
    if (!story || story.status !== "telling") return "late";

    const positions = data.byteLength / (DIM * 4);
    if (!Number.isInteger(positions) || positions < 1 || start < 0 || start + positions > MAX_TOKENS)
      throw new ConvexError("That thought is the wrong shape.");
    if (!Number.isInteger(stage) || stage < 1 || stage > SPEAK) throw new ConvexError("No such part.");
    if (word && !(thought.stage === SPEAK && holds(member.part, SPEAK)))
      throw new ConvexError("Only the voice can speak.");
    if (!word && thought.stage === SPEAK) throw new ConvexError("The voice has to say something.");
    if (word && (word.text.length > 40 || word.options.length > 5 || word.options.some((o) => o.text.length > 40)))
      throw new ConvexError("That word is too long.");

    const passes = story.passes + 1;
    if (!word) {
      await ctx.db.patch("stories", story._id, { passes });
      await handOver(ctx, circle, await membersOf(ctx, circle._id), { hop: hop + 1, stage, start, data });
      return "passed";
    }

    const over = word.token === EOS || word.token === BOS;
    const tokens = over ? story.tokens : [...story.tokens, word.token];
    if (!over) await ctx.db.insert("words", { storyId: story._id, index: story.tokens.length, options: word.options });
    const settled = tokens.length >= SETTLE && /[.!?]"?$/.test(word.text);
    const done = over || settled || tokens.length >= LIMIT || start + positions >= MAX_TOKENS;
    await ctx.db.patch("stories", story._id, {
      passes,
      tokens,
      pieces: over ? story.pieces : [...story.pieces, word.text],
      status: done ? "done" : "telling",
    });
    if (done) await dropThought(ctx, circle._id);
    else await handOver(ctx, circle, await membersOf(ctx, circle._id), { hop: hop + 1, stage, start, data });
    return "passed";
  },
});

export const wordOptions = query({
  args: { storyId: v.id("stories"), index: v.number() },
  handler: async (ctx, { storyId, index }) => {
    const word = await ctx.db
      .query("words").withIndex("by_story", (q) => q.eq("storyId", storyId).eq("index", index)).unique();
    return word?.options ?? null;
  },
});

/** Go back to one word, say something else there, and let the circle carry on from that. */
export const swap = mutation({
  args: { ...me, storyId: v.id("stories"), index: v.number(), token: v.number() },
  returns: v.null(),
  handler: async (ctx, { memberId, secret, storyId, index, token }) => {
    const { circle } = await requireMember(ctx, memberId, secret);
    const story = await ctx.db.get("stories", storyId);
    if (!story || circle.storyId !== storyId) throw new ConvexError("The circle has moved on to another story.");
    const word = await ctx.db
      .query("words").withIndex("by_story", (q) => q.eq("storyId", storyId).eq("index", index)).unique();
    const choice = word?.options.find((o) => o.token === token);
    if (!choice) throw new ConvexError("The circle never considered that word.");
    await allow(ctx, circle._id);
    const later = await ctx.db
      .query("words").withIndex("by_story", (q) => q.eq("storyId", storyId).gt("index", index)).take(LIMIT);
    for (const row of later) await ctx.db.delete("words", row._id);
    const over = token === EOS || token === BOS;
    const wasDone = story.status === "done";
    await ctx.db.patch("stories", storyId, {
      tokens: over ? story.tokens.slice(0, index) : [...story.tokens.slice(0, index), token],
      pieces: over ? story.pieces.slice(0, index) : [...story.pieces.slice(0, index), choice.text],
      status: over ? "done" : "telling",
    });
    if (over) await dropThought(ctx, circle._id);
    else await restart(ctx, circle._id);
    // A story still being told already has its watch running.
    if (wasDone && !over) await ctx.scheduler.runAfter(WATCH_MS, internal.stories.watch, { storyId });
    return null;
  },
});

/** While a story runs, notice within seconds when somebody's phone goes quiet or gets stuck. */
export const watch = internalMutation({
  args: { storyId: v.id("stories") },
  returns: v.null(),
  handler: async (ctx, { storyId }) => {
    const story = await ctx.db.get("stories", storyId);
    if (!story || story.status !== "telling") return null;
    const now = Date.now();
    const beats = await ctx.db
      .query("heartbeats").withIndex("by_circle", (q) => q.eq("circleId", story.circleId)).collect();
    const gone = new Set<Id<"members">>(beats.filter((b) => now - b.seenAt > STALE_MS).map((b) => b.memberId));
    const baton = await ctx.db
      .query("batons").withIndex("by_circle", (q) => q.eq("circleId", story.circleId)).unique();
    if (baton?.holder && now - baton.movedAt > STUCK_MS) gone.add(baton.holder);
    for (const id of gone) {
      const member: Doc<"members"> | null = await ctx.db.get("members", id);
      if (member) await remove(ctx, member);
    }
    if (gone.size > 0) await reshare(ctx, story.circleId);
    // Nobody left: stop watching. members.join starts it again.
    if (beats.length === gone.size) return null;
    await ctx.scheduler.runAfter(WATCH_MS, internal.stories.watch, { storyId });
    return null;
  },
});
