import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { releaseVersionSchema } from "./lib/desktop_release";

// Only deployment administrators (CLI/CI deploy key) can upload and publish.
export const uploadUrl = internalMutation({ args: {}, handler: (ctx) => ctx.storage.generateUploadUrl() });
export const publish = internalMutation({
  args: { version: v.string(), notes: v.string(), assets: v.array(v.object({
    platform: v.string(), storageId: v.id("_storage"), signature: v.string(),
    installerId: v.id("_storage"),
  })) },
  handler: async (ctx, args) => {
    releaseVersionSchema.parse(args.version);
    const required = ["darwin-aarch64", "darwin-x86_64", "linux-x86_64", "windows-x86_64"];
    if (args.assets.length !== required.length || required.some((p) => !args.assets.some((a) => a.platform === p))) {
      throw new Error("All four platforms are required");
    }
    if (await ctx.db.query("desktopReleases").withIndex("by_version", (q) => q.eq("version", args.version)).unique()) {
      throw new Error("Published versions are immutable");
    }
    for (const asset of args.assets) {
      if (!asset.signature.trim() || asset.signature.length > 16384) throw new Error("Missing signature");
      for (const id of [asset.storageId, asset.installerId]) {
        const file = await ctx.db.system.get(id);
        if (!file || file.size === 0) throw new Error("Missing release file");
      }
    }
    await ctx.db.insert("desktopReleases", { ...args, publishedAt: Date.now() });
  },
});
export const read = internalQuery({
  args: { version: v.optional(v.string()) },
  handler: async (ctx, { version }) => {
    const release = version
      ? await ctx.db.query("desktopReleases").withIndex("by_version", (q) => q.eq("version", version)).unique()
      : await ctx.db.query("desktopReleases").withIndex("by_published").order("desc").first();
    if (!release) return null;
    return { ...release, assets: await Promise.all(release.assets.map(async (asset) => ({
      ...asset, url: await ctx.storage.getUrl(asset.storageId), installerUrl: await ctx.storage.getUrl(asset.installerId),
    }))) };
  },
});
