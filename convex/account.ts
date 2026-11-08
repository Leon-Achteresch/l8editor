import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireMember } from "./lib/member_access";

export const current = query({
  args: {},
  returns: v.object({ subject: v.string(), name: v.union(v.string(), v.null()) }),
  handler: async (ctx) => {
    const identity = await requireMember(ctx);
    return { subject: identity.subject, name: identity.name ?? null };
  },
});
