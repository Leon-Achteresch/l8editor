// @vitest-environment node
import { describe, expect, it } from "vitest";
import { UPDATE_PLATFORMS, checkInstallers, expectedInstallers, updateManifest } from "./desktop-release-bundle.mjs";
import { verifyReleaseManifest } from "./desktop-release-manifest.mjs";

const version = "1.6.0";
const repository = "owner/editor";
const signed = expectedInstallers(version).filter((name) => !name.endsWith(".dmg"));
const files = [...expectedInstallers(version), ...signed.map((name) => `${name}.sig`)];
const signatures = Object.fromEntries(signed.map((name) => [name, `signature of ${name}\n`]));
const history = [{ version, date: "2026-12-23", new: [{ de: "Masken", en: "Masks" }], improved: [], fixed: [] }];

describe("the complete release", () => {
  it("needs every installer and signature and nothing else", () => {
    expect(() => checkInstallers(version, files)).not.toThrow();
    for (const name of files) expect(() => checkInstallers(version, files.filter((file) => file !== name))).toThrow(name);
    expect(() => checkInstallers(version, [...files, "extra.exe"])).toThrow("extra.exe");
  });
  it("offers each installation its own package format and shows the notes to old and new apps", () => {
    const manifest = updateManifest({ repository, version, signatures, history, publishedAt: "2026-12-23T00:00:00.000Z" });
    expect(Object.keys(manifest.platforms)).toEqual(UPDATE_PLATFORMS);
    expect(manifest.platforms["windows-x86_64-msi"].url).toBe("https://github.com/owner/editor/releases/download/v1.6.0/l8editor_1.6.0_x64_en-US.msi");
    expect(manifest.platforms["linux-x86_64-deb"].signature).toBe("signature of l8editor_1.6.0_amd64.deb");
    expect(manifest.notes).toBe("Neu\n• Masken");
    expect(manifest.releaseNotes).toEqual(history);
    const release = { isDraft: true, isPrerelease: false, assets: files.map((name) => ({ name, size: 1 })) };
    expect(verifyReleaseManifest(manifest, release, { repository, version })).toHaveLength(UPDATE_PLATFORMS.length);
  });
  it("stops without a signature or without notes", () => {
    expect(() => updateManifest({ repository, version, signatures: {}, history, publishedAt: "" })).toThrow("Missing signature");
    expect(() => updateManifest({ repository, version, signatures, history: [], publishedAt: "" })).toThrow("Missing release notes");
  });
});
