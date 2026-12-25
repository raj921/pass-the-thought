import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { limits } from "./limits";
import { requireMember } from "./ring";

/** Check and count a helper before paying for it. Returns the circle's code. */
export const reserve = internalMutation({
  args: { memberId: v.id("members"), secret: v.string() },
  returns: v.string(),
  handler: async (ctx, { memberId, secret }) => {
    const { circle } = await requireMember(ctx, memberId, secret);
    const here = await limits.limit(ctx, "helperPerCircle", { key: circle._id });
    const overall = here.ok && (await limits.limit(ctx, "helperOverall"));
    if (!overall || !overall.ok) throw new ConvexError("All the helpers are busy. Invite a friend instead?");
    return circle.code;
  },
});
