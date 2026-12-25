import { httpRouter } from "convex/server";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction } from "./_generated/server";

const http = httpRouter();

// A closing tab can't finish a mutation, but it can send a beacon.
http.route({
  path: "/leave",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const [memberId, secret] = (await request.text()).slice(0, 200).split(" ");
    if (!memberId || !secret) return new Response(null, { status: 400 });
    try {
      await ctx.runMutation(api.members.leave, { memberId: memberId as Id<"members">, secret });
    } catch {
      return new Response(null, { status: 400 });
    }
    return new Response(null, { status: 204 });
  }),
});

export default http;
