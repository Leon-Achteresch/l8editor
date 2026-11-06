import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

const MAX_INLINE_BYTES = 750_000;
const MAX_PROJECT_BYTES = 100_000_000;

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    const documents = await ctx.db.query("documents").withIndex("by_owner_key", q => q.eq("owner", identity.tokenIdentifier)).collect();
    return Promise.all(documents.map(async document => ({ ...document, downloadUrl: document.storageId ? await ctx.storage.getUrl(document.storageId) : null })));
  },
});

export const put = mutation({
  args: { storageId: v.optional(v.id("_storage")), expectedSubject: v.string(), key: v.string(), content: v.string(), baseRevision: v.number(), operation: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    if (identity.subject !== args.expectedSubject) throw new ConvexError("Account changed; local changes retained");
    if (!args.key.trim() || args.key.length > 512 || !args.operation || args.operation.length > 100 ||
        !Number.isSafeInteger(args.baseRevision) || args.baseRevision < 0 || new TextEncoder().encode(args.content).length > MAX_INLINE_BYTES) {
      throw new ConvexError("Invalid document");
    }
    const existing = await ctx.db.query("documents").withIndex("by_owner_key", q => q.eq("owner", identity.tokenIdentifier).eq("key", args.key)).unique();
    if (existing?.operation === args.operation) return { revision: existing.revision };
    if ((existing?.revision ?? 0) !== args.baseRevision) throw new ConvexError("Document conflict: local changes retained");
    const storageId = args.storageId;
    if (storageId) {
      const upload = await ctx.db.query("documentUploads").withIndex("by_storage", q => q.eq("storageId", storageId)).unique();
      if (upload?.owner !== identity.tokenIdentifier) throw new ConvexError("Invalid document upload");
      const used = await ctx.db.query("documents").withIndex("by_storage", q => q.eq("storageId", storageId)).first();
      if (used && used._id !== existing?._id) throw new ConvexError("Document upload already used");
    }
    const revision = args.baseRevision + 1;
    const fields = { storageId: args.storageId, content: args.content, revision, operation: args.operation, updatedAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, fields);
    else await ctx.db.insert("documents", { owner: identity.tokenIdentifier, key: args.key, ...fields });
    const previousStorageId = existing?.storageId;
    if (previousStorageId && previousStorageId !== args.storageId) {
      await ctx.storage.delete(previousStorageId);
      const old = await ctx.db.query("documentUploads").withIndex("by_storage", q => q.eq("storageId", previousStorageId)).unique();
      if (old) await ctx.db.delete(old._id);
    }
    return { revision };
  },
});

export const uploadUrl = mutation({
  args: { expectedSubject: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== args.expectedSubject) throw new ConvexError("Sign in required");
    return ctx.storage.generateUploadUrl();
  },
});

export const registerUpload = mutation({
  args: { expectedSubject: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== args.expectedSubject) throw new ConvexError("Sign in required");
    const metadata = await ctx.db.system.get(args.storageId);
    if (!metadata || metadata.contentType !== "application/json" || metadata.size > MAX_PROJECT_BYTES) throw new ConvexError("Invalid document upload");
    const existing = await ctx.db.query("documentUploads").withIndex("by_storage", q => q.eq("storageId", args.storageId)).unique();
    if (existing && existing.owner !== identity.tokenIdentifier) throw new ConvexError("Invalid document upload");
    if (!existing) await ctx.db.insert("documentUploads", { owner: identity.tokenIdentifier, storageId: args.storageId });
  },
});

export const discardUpload = mutation({
  args: { expectedSubject: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== args.expectedSubject) throw new ConvexError("Sign in required");
    const upload = await ctx.db.query("documentUploads").withIndex("by_storage", q => q.eq("storageId", args.storageId)).unique();
    if (upload?.owner !== identity.tokenIdentifier) throw new ConvexError("Invalid document upload");
    const used = await ctx.db.query("documents").withIndex("by_storage", q => q.eq("storageId", args.storageId)).first();
    if (used) return;
    await ctx.storage.delete(args.storageId);
    await ctx.db.delete(upload._id);
  },
});
