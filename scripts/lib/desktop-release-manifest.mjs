import { UPDATE_PLATFORMS } from "./desktop-release-bundle.mjs";

export function verifyReleaseManifest(manifest, release, { repository, version }) {
  if (!release.isDraft || release.isPrerelease) throw new Error("Release must remain a stable draft until verification is complete.");
  if (manifest.version !== version) throw new Error("Release manifest version mismatch.");
  return UPDATE_PLATFORMS.map((platform) => {
    const update = manifest.platforms?.[platform];
    if (!update || typeof update.signature !== "string" || !update.signature.trim()) throw new Error(`Missing signed platform: ${platform}`);
    const url = new URL(update.url);
    const prefix = `/${repository}/releases/download/v${version}/`;
    const assetName = decodeURIComponent(url.pathname.slice(prefix.length));
    const artifact = release.assets.find((asset) => asset.name === assetName);
    const signature = release.assets.find((asset) => asset.name === `${assetName}.sig`);
    if (url.origin !== "https://github.com" || url.username || url.password || url.search || url.hash || !url.pathname.startsWith(prefix) || !assetName || assetName.includes("/") || !artifact?.size || !signature?.size) {
      throw new Error(`Incomplete release artifacts: ${platform}`);
    }
    return { assetName, signature: update.signature.trim() };
  });
}
