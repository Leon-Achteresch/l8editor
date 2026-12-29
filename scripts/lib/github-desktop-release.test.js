// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { checkMacSigning, checkWindowsSigning } from "./desktop-release-preflight.mjs";
import { githubApi } from "./github-api.mjs";
import { checkReleaseSlot, checkUploadedAssets, listReleases, prepareGitHubRelease } from "./github-desktop-release.mjs";

const slot = { version: "0.2.0", sha: "a".repeat(40) };
const leftover = { id: 7, tag_name: "v0.2.0", draft: true, author: { login: "github-actions[bot]" } };

function server(releases, tag = null) {
  const requests = [];
  const fetcher = vi.fn(async (url, { method, body }) => {
    const path = url.split("/repos/owner/editor/")[1];
    requests.push([method, path, body && JSON.parse(body)]);
    if (path.startsWith("git/ref/")) return new Response(JSON.stringify(tag), { status: tag ? 200 : 404 });
    if (method === "DELETE") return new Response(null, { status: 204 });
    return new Response(JSON.stringify(method === "POST" ? { id: 42 } : releases));
  });
  return { requests, api: githubApi({ repository: "owner/editor", token: "secret" }, fetcher) };
}

describe("publishing a release", () => {
  it("creates a draft for the tested commit without creating the tag", async () => {
    const { api, requests } = server([]);
    expect(await prepareGitHubRelease(api, { ...slot, body: "Notes" })).toEqual({ id: 42 });
    expect(requests.at(-1)).toEqual(["POST", "releases", { tag_name: "v0.2.0", target_commitish: slot.sha, name: "l8editor v0.2.0", body: "Notes", draft: true, prerelease: false }]);
    expect(requests.some(([method, path]) => method === "POST" && path.startsWith("git/"))).toBe(false);
  });
  it("replaces only the draft an interrupted run left behind", async () => {
    const { api, requests } = server([leftover, { ...leftover, id: 8, tag_name: "v0.1.0" }]);
    await prepareGitHubRelease(api, slot);
    expect(requests.filter(([method]) => method === "DELETE").map(([, path]) => path)).toEqual(["releases/7"]);
  });
  it.each([
    ["published release", [{ ...leftover, draft: false }], null, "already published"],
    ["draft made by hand", [{ ...leftover, author: { login: "owner" } }], null, "by hand"],
    ["existing tag", [], { object: {} }, "already exists"],
  ])("does not touch a %s", async (_, releases, tag, message) => {
    const { api, requests } = server(releases, tag);
    await expect(prepareGitHubRelease(api, slot)).rejects.toThrow(message);
    expect(requests.every(([method]) => method === "GET")).toBe(true);
  });
  it("rejects unusable versions and commits before any request", async () => {
    const { api, requests } = server([]);
    await expect(checkReleaseSlot(api, { ...slot, version: "1.0.0-beta" })).rejects.toThrow("stable release version");
    await expect(checkReleaseSlot(api, { ...slot, sha: "main" })).rejects.toThrow("release commit");
    expect(requests).toEqual([]);
  });
  it("reads every page of releases", async () => {
    const api = vi.fn(async (path) => Array.from({ length: path.endsWith("page=1") ? 100 : 3 }, () => leftover));
    expect(await listReleases(api)).toHaveLength(103);
  });
  it("fails on GitHub errors without leaking the answer", async () => {
    const api = githubApi({ repository: "owner/editor", token: "secret" }, async () => new Response("secret response", { status: 403 }));
    await expect(api("releases")).rejects.toThrow("GitHub request failed (403): GET releases");
    expect(() => githubApi({ repository: "owner/editor" })).toThrow("GH_TOKEN");
  });
  it("accepts an upload only when every file arrived unchanged", () => {
    const expected = [{ name: "a", size: 1, digest: "sha256:1" }];
    const uploaded = [{ ...expected[0], state: "uploaded" }];
    expect(() => checkUploadedAssets(expected, uploaded)).not.toThrow();
    for (const damage of [{ size: 2 }, { digest: "sha256:2" }, { state: "starter" }, { name: "b" }]) {
      expect(() => checkUploadedAssets(expected, [{ ...uploaded[0], ...damage }])).toThrow("damaged");
    }
    expect(() => checkUploadedAssets(expected, [...uploaded, { name: "extra" }])).toThrow("not tested");
  });
});

describe("signing certificates", () => {
  it("are optional but have to be complete", () => {
    const all = ["APPLE_CERTIFICATE", "APPLE_CERTIFICATE_PASSWORD", "APPLE_SIGNING_IDENTITY", "APPLE_ID", "APPLE_PASSWORD", "APPLE_TEAM_ID"];
    expect(checkMacSigning({})).toBe(false);
    expect(checkMacSigning(Object.fromEntries(all.map((key) => [key, "configured"])))).toBe(true);
    expect(() => checkMacSigning({ APPLE_CERTIFICATE: "configured", APPLE_ID: " " })).toThrow("APPLE_TEAM_ID");
    expect(checkWindowsSigning({ WINDOWS_CERTIFICATE: "" })).toBe(false);
    expect(checkWindowsSigning({ WINDOWS_CERTIFICATE: "configured", WINDOWS_CERTIFICATE_PASSWORD: "configured" })).toBe(true);
    expect(() => checkWindowsSigning({ WINDOWS_CERTIFICATE: "configured" })).toThrow("WINDOWS_CERTIFICATE_PASSWORD");
  });
});
