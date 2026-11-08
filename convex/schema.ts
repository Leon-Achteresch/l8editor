import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  desktopReleases: defineTable({
    version: v.string(), notes: v.string(), publishedAt: v.number(),
    assets: v.array(v.object({ platform: v.string(), storageId: v.id("_storage"), signature: v.string(), installerId: v.id("_storage") })),
  }).index("by_version", ["version"]).index("by_published", ["publishedAt"]),
  documents: defineTable({
    owner: v.string(), key: v.string(), content: v.string(), revision: v.number(),
    operation: v.string(), updatedAt: v.number(), storageId: v.optional(v.id("_storage")),
  }).index("by_owner_key", ["owner", "key"]).index("by_storage", ["storageId"]),
  documentUploads: defineTable({ owner: v.string(), storageId: v.id("_storage") }).index("by_storage", ["storageId"]),
  canvaConnections: defineTable({ owner: v.string(), accessToken: v.string(), refreshToken: v.string(), expiresAt: v.number(), refreshingUntil: v.optional(v.number()) }).index("by_owner", ["owner"]),
  canvaAuth: defineTable({ owner: v.string(), state: v.string(), verifier: v.string(), expiresAt: v.number() }).index("by_state", ["state"]).index("by_owner", ["owner"]),
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkId: v.string(),
    name: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    imageUrl: v.union(v.string(), v.null()),
    updatedAt: v.number(),
  }).index("by_token_identifier", ["tokenIdentifier"]),
});
