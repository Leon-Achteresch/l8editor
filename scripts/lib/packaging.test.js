// @vitest-environment node
import { describe, expect, it } from "vitest";
import { packagingFiles, recordsNewerRelease } from "./packaging.mjs";

const digits = { "x64-setup.exe": "a", "amd64.deb": "b", "aarch64.dmg": "c", "x64.dmg": "d" };
function release(overrides = {}) {
  const assets = Object.entries(digits).map(([suffix, digit]) => ({ name: `l8editor_2.3.4_${suffix}`, digest: `sha256:${digit.repeat(64)}` }));
  return { tagName: "v2.3.4", isDraft: false, isPrerelease: false, assets, ...overrides };
}

describe("package manifests", () => {
  it("pin every channel to the release files and their digests", () => {
    const files = packagingFiles(release());
    const base = "https://github.com/Leon-Achteresch/l8editor/releases/download/v2.3.4/l8editor_2.3.4_";
    expect(files["packaging/winget/LeonAchteresch.l8editor.installer.yaml"]).toContain(`InstallerUrl: ${base}x64-setup.exe\n  InstallerSha256: ${"A".repeat(64)}`);
    const scoop = JSON.parse(files["packaging/scoop/l8editor.json"]);
    expect(scoop.architecture["64bit"]).toEqual({ url: `${base}x64-setup.exe#/dl.7z`, hash: "a".repeat(64) });
    expect(files["Casks/l8editor.rb"]).toContain(`sha256 arm:   "${"c".repeat(64)}",\n         intel: "${"d".repeat(64)}"`);
    expect(files["packaging/aur/PKGBUILD"]).toContain("l8editor_${pkgver}_amd64.deb");
    expect(files["packaging/aur/.SRCINFO"]).toContain(`source = ${base}amd64.deb\n\tsha256sums = ${"b".repeat(64)}`);
    expect(files["packaging/flatpak/com.leon.l8editor.yml"]).toContain(`url: ${base}amd64.deb\n        sha256: ${"b".repeat(64)}`);
  });
  it("are never replaced by those of an older release", () => {
    const recorded = packagingFiles(release())["packaging/scoop/l8editor.json"];
    expect(["2.3.3", "2.3.4", "2.10.0"].map((version) => recordsNewerRelease(recorded, version))).toEqual([true, false, false]);
  });
  it("rejects drafts, prereleases and files without a digest", () => {
    expect(() => packagingFiles(release({ isDraft: true }))).toThrow("published stable release");
    expect(() => packagingFiles(release({ isPrerelease: true }))).toThrow("published stable release");
    expect(() => packagingFiles(release({ tagName: "v2.3.4-beta" }))).toThrow("stable release version");
    expect(() => packagingFiles(release({ assets: release().assets.slice(1) }))).toThrow("x64-setup.exe");
    expect(() => packagingFiles(release({ assets: release().assets.map((asset) => ({ ...asset, digest: null })) }))).toThrow("SHA-256");
  });
});
