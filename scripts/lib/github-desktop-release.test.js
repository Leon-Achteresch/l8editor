// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { prepareGitHubRelease } from "./github-desktop-release.mjs";
import { checkMacSigning } from "./desktop-release-preflight.mjs";

const options = { repository: "owner/editor", token: "secret", version: "0.1.0", sha: "a".repeat(40) };
function mockApi(responses) {
  return vi.fn(async () => {
    const result = responses.shift();
    return new Response(JSON.stringify(result), { status: result === null ? 404 : 200 });
  });
}
describe("automatic release", () => {
  it("creates a tag at the tested commit and an unpublished stable release", async () => {
    const fetcher = mockApi([null, null, {}, { id: 42 }]);
    expect(await prepareGitHubRelease(options, fetcher)).toEqual({ id: 42 });
    const bodies = fetcher.mock.calls.slice(2).map(([, request]) => JSON.parse(request.body));
    expect(bodies).toEqual([
      { ref: "refs/tags/v0.1.0", sha: options.sha },
      { tag_name: "v0.1.0", target_commitish: options.sha, name: "L8 Editor v0.1.0", draft: true, prerelease: false, generate_release_notes: true },
    ]);
  });
  it("resumes a draft only for the same commit without mutations", async () => {
    const draft = { id: 42, draft: true, prerelease: false, target_commitish: options.sha };
    const fetcher = mockApi([{ object: { type: "commit", sha: options.sha } }, draft]);
    expect(await prepareGitHubRelease(options, fetcher)).toEqual(draft);
    expect(fetcher.mock.calls.every(([, request]) => request.method === "GET")).toBe(true);
  });
  it.each([
    { draft: false, prerelease: false, target_commitish: options.sha },
    { draft: true, prerelease: true, target_commitish: options.sha },
    { draft: true, prerelease: false, target_commitish: "b".repeat(40) },
  ])("protects published versions and unrelated drafts", async (release) => {
    const fetcher = mockApi([{ object: { type: "commit", sha: options.sha } }, release]);
    await expect(prepareGitHubRelease(options, fetcher)).rejects.toThrow("Increase the application version");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("rejects a tag at a different commit", async () => {
    const fetcher = mockApi([{ object: { type: "commit", sha: "b".repeat(40) } }]);
    await expect(prepareGitHubRelease(options, fetcher)).rejects.toThrow("another commit");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("resolves annotated tags before comparing commits", async () => {
    const fetcher = mockApi([{ object: { type: "tag", sha: "c".repeat(40) } }, { object: { type: "commit", sha: "b".repeat(40) } }]);
    await expect(prepareGitHubRelease(options, fetcher)).rejects.toThrow("another commit");
  });
  it("fails closed on GitHub errors without leaking credentials", async () => {
    const fetcher = vi.fn(async () => new Response("secret response", { status: 403 }));
    await expect(prepareGitHubRelease(options, fetcher)).rejects.toThrow("(403)");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("accepts complete or absent macOS signing secrets but rejects partial ones", () => {
    const all = ["APPLE_CERTIFICATE", "APPLE_CERTIFICATE_PASSWORD", "APPLE_SIGNING_IDENTITY", "APPLE_ID", "APPLE_PASSWORD", "APPLE_TEAM_ID"];
    expect(checkMacSigning({})).toBe(false);
    expect(checkMacSigning(Object.fromEntries(all.map((key) => [key, "configured"])))).toBe(true);
    expect(() => checkMacSigning({ APPLE_CERTIFICATE: "configured", APPLE_ID: " " })).toThrow("APPLE_TEAM_ID");
  });
});
