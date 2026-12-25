import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { MAX_MEMBERS, memberFor, membersOf, remove, reshare } from "./ring";

export const STALE_MS = 7_000;
const me = { memberId: v.id("members"), secret: v.string() };

export const join = mutation({
  args: {
    code: v.string(),
    name: v.string(),
    kind: v.union(v.literal("person"), v.literal("helper")),
    secret: v.string(),
  },
  returns: v.id("members"),
  handler: async (ctx, { code, name, kind, secret }) => {
    if (secret.length < 32 || secret.length > 64) throw new ConvexError("Bad secret.");
    const circle = await ctx.db.query("circles").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (!circle) throw new ConvexError("There's no circle with that code.");
    const members = await membersOf(ctx, circle._id);
    // A retry after a dropped connection must not add the same device twice.
    const again = members.find((m) => m.secret === secret);
    if (again) return again._id;
    if (members.length >= MAX_MEMBERS) throw new ConvexError("This circle is full.");
    const memberId = await ctx.db.insert("members", {
      circleId: circle._id,
      name: name.trim().slice(0, 20) || "Someone",
      kind,
      secret,
      part: null,
    });
    await ctx.db.insert("heartbeats", { memberId, circleId: circle._id, seenAt: Date.now() });
    await reshare(ctx, circle._id);
    // The watch stops when a circle empties, so the first one back restarts it.
    if (members.length === 0 && circle.storyId)
      await ctx.scheduler.runAfter(0, internal.stories.watch, { storyId: circle.storyId });
    return memberId;
  },
});

/** False means we gave this member's part away; the device should join again. */
export const beat = mutation({
  args: me,
  returns: v.boolean(),
  handler: async (ctx, { memberId, secret }) => {
    if (!(await memberFor(ctx, memberId, secret))) return false;
    const row = await ctx.db
      .query("heartbeats").withIndex("by_member", (q) => q.eq("memberId", memberId)).unique();
    if (row) await ctx.db.patch("heartbeats", row._id, { seenAt: Date.now() });
    return true;
  },
});

export const leave = mutation({
  args: me,
  returns: v.null(),
  handler: async (ctx, { memberId, secret }) => {
    const member = await memberFor(ctx, memberId, secret);
    if (!member) return null;
    await remove(ctx, member);
    await reshare(ctx, member.circleId);
    return null;
  },
});

/** The part I should have loaded, and where I am in the order (the first two keep the voice ready). */
export const mine = query({
  args: me,
  handler: async (ctx, { memberId, secret }) => {
    const member = await memberFor(ctx, memberId, secret);
    if (!member) return null;
    const members = await membersOf(ctx, member.circleId);
    return { part: member.part, rank: members.findIndex((m) => m._id === memberId) };
  },
});

/** Let go of devices that went quiet in circles with no story running. Stories have their own, faster watch. */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const quiet = await ctx.db
      .query("heartbeats")
      .withIndex("by_seenAt", (q) => q.lt("seenAt", Date.now() - STALE_MS))
      .take(100);
    for (const { memberId } of quiet) {
      const member = await ctx.db.get("members", memberId);
      if (member) await remove(ctx, member);
    }
    for (const circleId of new Set(quiet.map((q) => q.circleId))) await reshare(ctx, circleId);
    return null;
  },
});
