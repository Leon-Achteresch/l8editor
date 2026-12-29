// @vitest-environment node
import { describe, expect, it } from "vitest";
import { UPDATE_PLATFORMS } from "./desktop-release-bundle.mjs";
import { verifyReleaseManifest } from "./desktop-release-manifest.mjs";
const options = { repository: "owner/editor", version: "0.1.0" };
function fixture() {
  const platforms = Object.fromEntries(UPDATE_PLATFORMS.map((platform) => [platform, {
    url: `https://github.com/owner/editor/releases/download/v0.1.0/${platform}.zip`, signature: "signed",
  }]));
  const assets = Object.keys(platforms).flatMap((platform) => [{ name: `${platform}.zip`, size: 100 }, { name: `${platform}.zip.sig`, size: 50 }]);
  return { manifest: { version: "0.1.0", platforms }, release: { isDraft: true, isPrerelease: false, assets } };
}
describe("complete release verification", () => {
  it("accepts only a complete stable draft", () => {
    const { manifest, release } = fixture();
    expect(verifyReleaseManifest(manifest, release, options)).toHaveLength(UPDATE_PLATFORMS.length);
  });
  it.each(["platform", "signature", "artifact", "empty", "foreign", "placeholder", "credentials", "version", "published", "prerelease"])("blocks publication for %s", (invalid) => {
    const { manifest, release } = fixture();
    if (invalid === "platform") delete manifest.platforms["linux-x86_64"];
    if (invalid === "signature") manifest.platforms["linux-x86_64"].signature = " ";
    if (invalid === "artifact") release.assets.pop();
    if (invalid === "empty") release.assets[0].size = 0;
    if (invalid === "foreign") manifest.platforms["linux-x86_64"].url = "https://example.com/linux.zip";
    if (invalid === "placeholder") manifest.platforms["linux-x86_64"].url = manifest.platforms["linux-x86_64"].url.replace("v0.1.0", "v__VERSION__");
    if (invalid === "credentials") manifest.platforms["linux-x86_64"].url = "https://user:pass@github.com/owner/editor/releases/download/v0.1.0/linux-x86_64.zip";
    if (invalid === "version") manifest.version = "0.2.0";
    if (invalid === "published") release.isDraft = false;
    if (invalid === "prerelease") release.isPrerelease = true;
    expect(() => verifyReleaseManifest(manifest, release, options)).toThrow();
  });
});
