// @vitest-environment node
import { expect, it } from "vitest";
import { matchesPublishedRelease } from "./published-desktop-release.mjs";
const platforms = ["darwin-aarch64", "darwin-x86_64", "windows-x86_64", "linux-x86_64"];
function fixture() {
  return {
    release: { version: "0.1.0", assets: platforms.map((platform) => ({ platform, signature: "signed", url: "https://storage/update", installerUrl: "https://storage/installer" })) },
    manifest: { version: "0.1.0", platforms: Object.fromEntries(platforms.map((platform) => [platform, { signature: "signed" }])) },
  };
}
it("allows publication retries after a successful Convex mutation", () => {
  const { release, manifest } = fixture();
  expect(matchesPublishedRelease(release, manifest)).toBe(true);
});
it.each(["version", "missing", "duplicate", "signature", "storage"])("refuses to reuse a release with mismatched %s", (invalid) => {
  const { release, manifest } = fixture();
  if (invalid === "version") release.version = "0.2.0";
  if (invalid === "missing") release.assets.pop();
  if (invalid === "duplicate") release.assets[1] = release.assets[0];
  if (invalid === "signature") release.assets[0].signature = "other";
  if (invalid === "storage") release.assets[0].installerUrl = null;
  expect(matchesPublishedRelease(release, manifest)).toBe(false);
});
