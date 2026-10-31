import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";

export const current = query({
  args: {},
  returns: v.object({ subject: v.string(), name: v.union(v.string(), v.null()) }),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    return { subject: identity.subject, name: identity.name ?? null };
  },
});
