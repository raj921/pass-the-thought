import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  circles: defineTable({
    code: v.string(),
    // Goes up whenever parts change hands. Work from an older epoch is ignored.
    epoch: v.number(),
    storyId: v.optional(v.id("stories")),
  }).index("by_code", ["code"]),

  members: defineTable({
    circleId: v.id("circles"),
    name: v.string(),
    kind: v.union(v.literal("person"), v.literal("helper")),
    // Proves a request comes from this member. Never returned by a query.
    secret: v.string(),
    part: v.union(v.object({ from: v.number(), to: v.number() }), v.null()),
  }).index("by_circle", ["circleId"]),

  // Apart from members so a heartbeat doesn't re-run every screen in the circle.
  heartbeats: defineTable({
    memberId: v.id("members"),
    circleId: v.id("circles"),
    seenAt: v.number(),
  })
    .index("by_member", ["memberId"])
    .index("by_circle", ["circleId"])
    .index("by_seenAt", ["seenAt"]),

  stories: defineTable({
    circleId: v.id("circles"),
    opener: v.string(),
    seed: v.number(),
    tokens: v.array(v.number()),
    pieces: v.array(v.string()),
    status: v.union(v.literal("telling"), v.literal("done")),
    passes: v.number(),
    heals: v.number(),
  }).index("by_circle", ["circleId"]),

  // What the voice nearly said at each word. Read one at a time, when somebody taps a word.
  words: defineTable({
    storyId: v.id("stories"),
    index: v.number(),
    options: v.array(v.object({ token: v.number(), text: v.string(), p: v.number() })),
  }).index("by_story", ["storyId", "index"]),

  // Who has the thought. Tiny, because everyone watches it.
  batons: defineTable({
    circleId: v.id("circles"),
    holder: v.union(v.id("members"), v.null()),
    hop: v.number(),
    stage: v.number(),
    movedAt: v.number(),
  }).index("by_circle", ["circleId"]),

  // The thought itself. Only its holder reads it, so a pass wakes two devices, not the whole room.
  thoughts: defineTable({
    circleId: v.id("circles"),
    holder: v.union(v.id("members"), v.null()),
    epoch: v.number(),
    hop: v.number(),
    stage: v.number(),
    start: v.number(),
    // Absent at stage 0, where the voice builds it from the words so far.
    data: v.optional(v.bytes()),
  })
    .index("by_holder", ["holder"])
    .index("by_circle", ["circleId"]),
});
