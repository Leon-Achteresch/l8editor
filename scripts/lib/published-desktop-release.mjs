const PLATFORMS = ["darwin-aarch64", "darwin-x86_64", "windows-x86_64", "linux-x86_64"];

export function matchesPublishedRelease(release, manifest) {
  return release.version === manifest.version
    && Array.isArray(release.assets)
    && release.assets.length === PLATFORMS.length
    && PLATFORMS.every((platform) => {
      const asset = release.assets.find((entry) => entry.platform === platform);
      const signature = manifest.platforms?.[platform]?.signature?.trim();
      return Boolean(signature && asset?.signature === signature && asset.url && asset.installerUrl);
    });
}
