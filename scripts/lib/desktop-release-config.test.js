// @vitest-environment node
import { describe, expect, it } from "vitest";
import { desktopReleaseConfig } from "./desktop-release-config.mjs";

const env = {
  TAURI_UPDATER_PUBLIC_KEY: Buffer.from(`untrusted comment: minisign public key\n${"A".repeat(56)}\n`).toString("base64"),
  TAURI_SIGNING_PRIVATE_KEY: "private-signing-key",
};
const versions = { package: "0.1.0", cargo: "0.1.0", tauri: "0.1.0" };

describe("desktop release configuration", () => {
  it("points the updater at the public GitHub release without embedding secrets", () => {
    const config = desktopReleaseConfig(env, versions);
    expect(config.bundle.createUpdaterArtifacts).toBe(true);
    expect(config.plugins.updater.endpoints).toEqual(["https://github.com/Leon-Achteresch/l8editor/releases/latest/download/latest.json"]);
    expect(JSON.stringify(config)).not.toContain("private-signing-key");
  });
  it("rejects unsigned builds", () => {
    for (const invalid of [{ TAURI_SIGNING_PRIVATE_KEY: undefined }, { TAURI_UPDATER_PUBLIC_KEY: "invalid" }]) {
      expect(() => desktopReleaseConfig({ ...env, ...invalid }, versions)).toThrow();
    }
  });
  it("rejects inconsistent versions and tags", () => {
    expect(() => desktopReleaseConfig(env, { ...versions, tauri: "0.2.0" })).toThrow("same stable version");
    expect(() => desktopReleaseConfig({ ...env, GITHUB_REF_TYPE: "tag", GITHUB_REF_NAME: "v0.3.0" }, versions)).toThrow("release tag");
  });
});
