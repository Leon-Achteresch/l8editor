// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { publishRelease } from "./publish-release.mjs";

const sha = "a".repeat(40);
const assets = [{ name: "app.exe", size: 5, digest: "sha256:1" }, { name: "latest.json", size: 2, digest: "sha256:2" }];
const live = (version) => ({ id: 1, tag_name: `v${version}`, draft: false, prerelease: false, author: { login: "github-actions[bot]" } });

function github({ releases = [live("1.5.0")], comparison = "diverged", onPatch } = {}) {
  const state = { releases: [...releases], uploaded: [], writes: [] };
  const api = async (path, { method = "GET", body } = {}) => {
    if (method !== "GET") state.writes.push(`${method} ${path}`);
    const id = Number(path.match(/^releases\/(\d+)/)?.[1]);
    const release = state.releases.find((candidate) => candidate.id === id);
    if (path.startsWith("compare/")) return { status: path.startsWith(`compare/${sha}...v`) ? comparison : "behind" };
    if (path.startsWith("git/ref/tags/")) return null;
    if (path.startsWith("releases?")) return state.releases;
    if (path.includes("/assets?")) return state.uploaded;
    if (method === "POST") {
      state.releases.push({ ...body, id: 42, author: { login: "github-actions[bot]" } });
      return state.releases.at(-1);
    }
    if (method === "DELETE") state.releases = state.releases.filter((candidate) => candidate.id !== id);
    if (method === "PATCH") {
      onPatch?.(release, body);
      Object.assign(release, body);
    }
    return release ?? null;
  };
  const upload = vi.fn(async () => { state.uploaded = assets.map((asset) => ({ ...asset, state: "uploaded" })); });
  const publish = (options) => publishRelease({ api, upload, release: { tagName: "v1.6.0", assets }, body: "Notes", sha, expected: "1.5.0", rehearsal: false, ...options });
  return { state, upload, publish };
}
const versions = (state) => state.releases.map(({ tag_name, draft }) => `${tag_name}${draft ? " draft" : ""}`);

describe("the publishing step", () => {
  it("goes live only after every upload was compared", async () => {
    const { state, upload, publish } = github();
    expect(await publish()).toEqual({ published: true, message: "Published v1.6.0." });
    expect(upload).toHaveBeenCalledWith("v1.6.0", ["app.exe", "latest.json"]);
    expect(state.writes).toEqual(["POST releases", "PATCH releases/42"]);
    expect(versions(state)).toEqual(["v1.5.0", "v1.6.0"]);
  });
  it("leaves nothing behind when an upload fails or arrives damaged", async () => {
    for (const failure of [async () => { throw new Error("Connection lost"); }, async () => {}]) {
      const { state, upload, publish } = github();
      upload.mockImplementation(failure);
      await expect(publish()).rejects.toThrow();
      expect(versions(state)).toEqual(["v1.5.0"]);
    }
  });
  it("counts a release as published when only the answer got lost", async () => {
    const { state, publish } = github({ onPatch: (release, body) => { Object.assign(release, body); throw new Error("Timeout"); } });
    expect((await publish()).published).toBe(true);
    expect(versions(state)).toEqual(["v1.5.0", "v1.6.0"]);
  });
  it("never deletes a release whose state is unknown after publishing", async () => {
    const { state, publish } = github({ onPatch: () => { throw new Error("Timeout"); } });
    await expect(publish()).rejects.toThrow("Timeout");
    expect(state.writes).toEqual(["POST releases", "PATCH releases/42"]);
  });
  it("can be repeated after it already published these files", async () => {
    const uploaded = assets.map((asset) => ({ ...asset, state: "uploaded" }));
    const { state, publish } = github({ releases: [live("1.5.0"), { ...live("1.6.0"), assets: uploaded }], comparison: "identical" });
    expect((await publish()).published).toBe(true);
    expect(state.writes).toEqual([]);
  });
  it("does not record a rebuilt bundle whose files differ from the published ones", async () => {
    const uploaded = assets.map((asset) => ({ ...asset, digest: "sha256:other", state: "uploaded" }));
    const { publish } = github({ releases: [live("1.5.0"), { ...live("1.6.0"), assets: uploaded }], comparison: "identical" });
    expect((await publish()).published).toBe(false);
  });
  it.each(["1.6.0", "1.7.0"])("steps back when a later commit was already released as %s", async (newer) => {
    const { state, publish } = github({ releases: [live("1.5.0"), live(newer)], comparison: "ahead" });
    expect((await publish()).published).toBe(false);
    expect(state.writes).toEqual([]);
  });
  it("stops when a foreign release appeared or the known one vanished", async () => {
    for (const releases of [[live("1.5.0"), live("1.7.0")], []]) {
      const { state, publish } = github({ releases });
      await expect(publish()).rejects.toThrow("Run all jobs again");
      expect(state.writes).toEqual([]);
    }
  });
  it("changes nothing during a rehearsal", async () => {
    const { state, upload, publish } = github();
    expect((await publish({ rehearsal: true })).published).toBe(false);
    expect(state.writes).toEqual([]);
    expect(upload).not.toHaveBeenCalled();
  });
  it("publishes the very first release", async () => {
    expect((await github({ releases: [] }).publish({ expected: null })).published).toBe(true);
  });
});
