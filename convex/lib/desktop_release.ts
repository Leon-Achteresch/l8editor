import { z } from "zod";
import type { GithubRelease, UpdateManifest, UpdateRequest } from "../types/desktop_release";

export const releaseVersionSchema = z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
export const updateRequestSchema = z.object({
  target: z.enum(["darwin", "linux", "windows"]),
  arch: z.enum(["aarch64", "x86_64"]),
  current: releaseVersionSchema,
});
export const githubReleaseSchema = z.object({
  tag_name: z.string(), draft: z.boolean(), prerelease: z.boolean(),
  assets: z.array(z.object({ id: z.number().int().positive(), name: z.string(), browser_download_url: z.url() })),
});
export const updateManifestSchema = z.object({
  version: releaseVersionSchema,
  notes: z.string().max(100_000).optional(),
  pub_date: z.iso.datetime({ offset: true }),
  platforms: z.record(z.string(), z.object({ signature: z.string().min(1).max(16_384), url: z.url() })),
});

export function selectUpdateAsset(release: GithubRelease, manifest: UpdateManifest, request: UpdateRequest, repository: string) {
  if (release.draft || release.prerelease || release.tag_name !== `v${manifest.version}`) {
    throw new Error("Invalid stable release");
  }
  const platform = manifest.platforms[`${request.target}-${request.arch}`];
  if (!platform) return null;
  const asset = release.assets.find((item) => item.browser_download_url === platform.url);
  const expected = `https://github.com/${repository}/releases/download/${release.tag_name}/`;
  if (!asset || !platform.url.startsWith(expected) || asset.name === "latest.json" || asset.name.endsWith(".sig")) {
    throw new Error("Invalid update artifact");
  }
  return { asset, signature: platform.signature };
}
