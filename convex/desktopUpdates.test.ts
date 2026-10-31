import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const repository = "studio/private-editor";
const artifactUrl = `https://github.com/${repository}/releases/download/v0.2.0/editor.app.tar.gz`;
const release = { tag_name: "v0.2.0", draft: false, prerelease: false, assets: [
  { id: 1, name: "latest.json", browser_download_url: `https://github.com/${repository}/releases/download/v0.2.0/latest.json` },
  { id: 2, name: "editor.app.tar.gz", browser_download_url: artifactUrl },
] };
const manifest = { version: "0.2.0", notes: "A better editor", pub_date: "2026-10-31T10:00:00Z",
  platforms: { "darwin-aarch64": { signature: "signed-artifact", url: artifactUrl } } };

function mockGithub(options: { release?: unknown; manifest?: unknown; location?: string; private?: boolean } = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer server-only-token");
    expect(url.startsWith(`https://api.github.com/repos/${repository}/`)).toBe(true);
    if (url.endsWith(`${repository}/`)) return Response.json({ private: options.private ?? true });
    if (url.endsWith("/releases/assets/1")) return Response.json(options.manifest ?? manifest);
    if (url.endsWith("/releases/assets/2")) return new Response(null, { status: 302, headers: { Location: options.location ?? "https://release-assets.githubusercontent.com/signed-download" } });
    return Response.json(options.release ?? release);
  });
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("DESKTOP_GITHUB_REPOSITORY", repository);
  vi.stubEnv("DESKTOP_GITHUB_TOKEN", "server-only-token");
});
afterEach(() => vi.unstubAllEnvs());

describe("private desktop updates", () => {
  it("requires an authenticated user before contacting GitHub", async () => {
    const github = mockGithub();
    const backend = convexTest(schema, modules);
    for (const path of ["check", "download"]) {
      expect((await backend.fetch(`/desktop/updates/${path}`)).status).toBe(401);
    }
    expect(github).not.toHaveBeenCalled();
  });

  it("serves a signed manifest pointing back to authenticated Convex downloads", async () => {
    mockGithub();
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    const response = await backend.fetch("/desktop/updates/check?target=darwin&arch=aarch64&current=0.1.0");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ version: "0.2.0", signature: "signed-artifact", notes: "A better editor" });
    expect(new URL(body.url).pathname).toBe("/desktop/updates/download");
    expect(new URL(body.url).searchParams.get("version")).toBe("0.2.0");
    expect(JSON.stringify(body)).not.toContain("server-only-token");
    expect(JSON.stringify(body)).not.toContain("api.github.com");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects invalid platforms and versions without contacting GitHub", async () => {
    const github = mockGithub();
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    for (const query of ["target=android&arch=aarch64&current=0.1.0", "target=darwin&arch=aarch64&current=../../secrets"]) {
      expect((await backend.fetch(`/desktop/updates/check?${query}`)).status).toBe(400);
    }
    expect(github).not.toHaveBeenCalled();
  });

  it("returns no content for unsupported release platforms", async () => {
    mockGithub();
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    expect((await backend.fetch("/desktop/updates/check?target=windows&arch=x86_64&current=0.1.0")).status).toBe(204);
  });

  it("never distributes drafts, prereleases or mismatched artifacts", async () => {
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    for (const invalid of [{ ...release, draft: true }, { ...release, prerelease: true }, { ...release, tag_name: "v0.3.0" }, { ...release, assets: release.assets.slice(0, 1) }]) {
      mockGithub({ release: invalid });
      expect((await backend.fetch("/desktop/updates/check?target=darwin&arch=aarch64&current=0.1.0")).status).toBe(503);
      vi.restoreAllMocks();
    }
  });

  it("resolves an authorized artifact to a temporary GitHub download without proxying the binary", async () => {
    const github = mockGithub();
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    const response = await backend.fetch("/desktop/updates/download?target=darwin&arch=aarch64&current=0.1.0&version=0.2.0");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://release-assets.githubusercontent.com/signed-download");
    expect(github).toHaveBeenCalledWith(expect.stringContaining("releases/tags/v0.2.0"), expect.anything());
    expect(github).toHaveBeenCalledWith(expect.stringContaining("releases/assets/2"), expect.objectContaining({ redirect: "manual" }));
  });

  it("fails closed for public repositories and untrusted artifact redirects", async () => {
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    mockGithub({ private: false });
    expect((await backend.fetch("/desktop/updates/check?target=darwin&arch=aarch64&current=0.1.0")).status).toBe(503);
    vi.restoreAllMocks();
    mockGithub({ location: "https://evil.example/download" });
    expect((await backend.fetch("/desktop/updates/download?target=darwin&arch=aarch64&current=0.1.0&version=0.2.0")).status).toBe(503);
  });

  it("does not expose GitHub errors or server credentials", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("server-only-token"));
    const backend = convexTest(schema, modules).withIdentity({ subject: "alice" });
    const response = await backend.fetch("/desktop/updates/check?target=darwin&arch=aarch64&current=0.1.0");
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("server-only-token");
  });
});
