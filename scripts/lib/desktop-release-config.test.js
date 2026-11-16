// @vitest-environment node
import { describe, expect, it } from "vitest";
import { desktopReleaseConfig } from "./desktop-release-config.mjs";

const env = {
  VITE_CONVEX_URL: "https://editor-123.convex.cloud",
  VITE_APPWRITE_PROJECT_ID: "6af0afaf001d4863642d",
  VITE_APPWRITE_ENDPOINT: "https://fra.cloud.appwrite.io/v1",
  TAURI_UPDATER_PUBLIC_KEY: Buffer.from(`untrusted comment: minisign public key\n${"A".repeat(56)}\n`).toString("base64"),
  TAURI_SIGNING_PRIVATE_KEY: "private-signing-key",
};
const versions = { package: "0.1.0", cargo: "0.1.0", tauri: "0.1.0" };

describe("desktop release configuration", () => {
  it("uses an HTTPS Convex updater endpoint without embedding secrets", () => {
    const config = desktopReleaseConfig(env, versions);
    expect(config.bundle.createUpdaterArtifacts).toBe(true);
    expect(config.plugins.updater.endpoints).toEqual(["https://editor-123.convex.site/desktop/updates/check?target={{target}}&arch={{arch}}&current={{current_version}}"]);
    expect(JSON.stringify(config)).not.toContain("private-signing-key");
  });
  it("builds local-only releases without Appwrite configuration", () => {
    expect(() => desktopReleaseConfig({ ...env, VITE_APPWRITE_PROJECT_ID: undefined, VITE_APPWRITE_ENDPOINT: undefined }, versions)).not.toThrow();
  });
  it("supports regional Convex Cloud deployments", () => {
    const config = desktopReleaseConfig({ ...env, VITE_CONVEX_URL: "https://editor-123.eu-west-1.convex.cloud" }, versions);
    expect(config.plugins.updater.endpoints[0]).toContain("https://editor-123.eu-west-1.convex.site/");
  });
  it("rejects unsigned builds and local or mismatched deployments", () => {
    for (const invalid of [
      { VITE_CONVEX_URL: undefined }, { TAURI_SIGNING_PRIVATE_KEY: undefined }, { TAURI_UPDATER_PUBLIC_KEY: "invalid" },
      { VITE_CONVEX_URL: "http://127.0.0.1:3210" }, { VITE_CONVEX_URL: "https://example.com" },
      { VITE_CONVEX_SITE_URL: "https://another.convex.site" },
    ]) expect(() => desktopReleaseConfig({ ...env, ...invalid }, versions)).toThrow();
  });
  it("rejects inconsistent versions and tags", () => {
    expect(() => desktopReleaseConfig(env, { ...versions, tauri: "0.2.0" })).toThrow("same stable version");
    expect(() => desktopReleaseConfig({ ...env, GITHUB_REF_TYPE: "tag", GITHUB_REF_NAME: "v0.3.0" }, versions)).toThrow("release tag");
  });
});
