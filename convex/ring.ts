import { ConvexError } from "convex/values";
import { holds, shareOut } from "../src/lib/parts";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export const MAX_MEMBERS = 40;

export const membersOf = (ctx: QueryCtx, circleId: Id<"circles">) =>
  ctx.db.query("members").withIndex("by_circle", (q) => q.eq("circleId", circleId)).take(MAX_MEMBERS);

export async function memberFor(ctx: QueryCtx, memberId: Id<"members">, secret: string) {
  const member = await ctx.db.get("members", memberId);
  return member && member.secret === secret ? member : null;
}

export async function requireMember(ctx: QueryCtx, memberId: Id<"members">, secret: string) {
  const member = await memberFor(ctx, memberId, secret);
  if (!member) throw new ConvexError("You're no longer in this circle.");
  const circle = await ctx.db.get("circles", member.circleId);
  if (!circle) throw new ConvexError("This circle has closed.");
  return { member, circle };
}

export const holderOf = (members: Doc<"members">[], stage: number) =>
  members.find((m) => m.part && holds(m.part, stage))?._id ?? null;

/** Move the thought to whoever can work on `stage`. */
export async function handOver(
  ctx: MutationCtx,
  circle: Doc<"circles">,
  members: Doc<"members">[],
  next: { hop: number; stage: number; start: number; data?: ArrayBuffer },
) {
  const holder = holderOf(members, next.stage);
  const thought = { circleId: circle._id, holder, epoch: circle.epoch, ...next };
  const baton = { circleId: circle._id, holder, hop: next.hop, stage: next.stage, movedAt: Date.now() };
  const oldThought = await ctx.db
    .query("thoughts").withIndex("by_circle", (q) => q.eq("circleId", circle._id)).unique();
  const oldBaton = await ctx.db
    .query("batons").withIndex("by_circle", (q) => q.eq("circleId", circle._id)).unique();
  if (oldThought) await ctx.db.replace("thoughts", oldThought._id, thought);
  else await ctx.db.insert("thoughts", thought);
  if (oldBaton) await ctx.db.replace("batons", oldBaton._id, baton);
  else await ctx.db.insert("batons", baton);
}

export async function dropThought(ctx: MutationCtx, circleId: Id<"circles">) {
  const thought = await ctx.db
    .query("thoughts").withIndex("by_circle", (q) => q.eq("circleId", circleId)).unique();
  const baton = await ctx.db
    .query("batons").withIndex("by_circle", (q) => q.eq("circleId", circleId)).unique();
  if (thought) await ctx.db.delete("thoughts", thought._id);
  if (baton) await ctx.db.delete("batons", baton._id);
}

/**
 * Start a new epoch: everyone forgets the thought in flight, and the voice
 * rebuilds it from the words already spoken. Attention memory lived on the
 * devices, so this is the only way to get it back after somebody leaves.
 */
export async function restart(ctx: MutationCtx, circleId: Id<"circles">) {
  const circle = (await ctx.db.get("circles", circleId))!;
  await ctx.db.patch("circles", circleId, { epoch: circle.epoch + 1 });
  const story = circle.storyId && (await ctx.db.get("stories", circle.storyId));
  if (!story || story.status !== "telling") return;
  await handOver(ctx, { ...circle, epoch: circle.epoch + 1 }, await membersOf(ctx, circleId), {
    hop: story.passes,
    stage: 0,
    start: 0,
  });
}

/** Share the parts out again after somebody joins or leaves, then pick the story back up. */
export async function reshare(ctx: MutationCtx, circleId: Id<"circles">) {
  const members = await membersOf(ctx, circleId);
  const parts = shareOut(members.length);
  let changed = false;
  for (const [i, member] of members.entries()) {
    const part = parts[i];
    if (member.part?.from === part?.from && member.part?.to === part?.to) continue;
    await ctx.db.patch("members", member._id, { part });
    changed = true;
  }
  const baton = await ctx.db
    .query("batons").withIndex("by_circle", (q) => q.eq("circleId", circleId)).unique();
  const lost = baton !== null && !members.some((m) => m._id === baton.holder);
  if (!changed && !lost) return;
  const circle = (await ctx.db.get("circles", circleId))!;
  const story = circle.storyId && (await ctx.db.get("stories", circle.storyId));
  if (story && story.status === "telling")
    await ctx.db.patch("stories", story._id, { heals: story.heals + 1 });
  await restart(ctx, circleId);
}

export async function remove(ctx: MutationCtx, member: Doc<"members">) {
  const beat = await ctx.db
    .query("heartbeats").withIndex("by_member", (q) => q.eq("memberId", member._id)).unique();
  if (beat) await ctx.db.delete("heartbeats", beat._id);
  await ctx.db.delete("members", member._id);
}

