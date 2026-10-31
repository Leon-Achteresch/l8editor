import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { profileSchema } from "./lib/profile";

export const sync = mutation({
  args: {
    name: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    imageUrl: v.union(v.string(), v.null()),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    const profile = profileSchema.safeParse(args);
    if (!profile.success) throw new ConvexError("Invalid profile details");
    const existing = await ctx.db.query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    const fields = profile.data;
    if (existing) {
      if (existing.name !== fields.name || existing.email !== fields.email || existing.imageUrl !== fields.imageUrl) {
        await ctx.db.patch(existing._id, { ...fields, updatedAt: Date.now() });
      }
      return existing._id;
    }
    return ctx.db.insert("users", {
      ...fields,
      tokenIdentifier: identity.tokenIdentifier,
      clerkId: identity.subject,
      updatedAt: Date.now(),
    });
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    return ctx.db.query("users")
      .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
  },
});
