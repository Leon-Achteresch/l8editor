import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  documents: defineTable({
    owner: v.string(), key: v.string(), content: v.string(), revision: v.number(),
    operation: v.string(), updatedAt: v.number(), storageId: v.optional(v.id("_storage")),
  }).index("by_owner_key", ["owner", "key"]).index("by_storage", ["storageId"]),
  documentUploads: defineTable({ owner: v.string(), storageId: v.id("_storage") }).index("by_storage", ["storageId"]),
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkId: v.string(),
    name: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    imageUrl: v.union(v.string(), v.null()),
    updatedAt: v.number(),
  }).index("by_token_identifier", ["tokenIdentifier"]),
});
