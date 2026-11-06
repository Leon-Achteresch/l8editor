import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const issue = { title: "Timeline: Zoom springt zurück", body: "### Beschreibung\nHallo @team", kind: "bug" as const };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("DESKTOP_GITHUB_REPOSITORY", "studio/editor");
  vi.stubEnv("ISSUES_GITHUB_TOKEN", "server-only-token");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("issues.create", () => {
  it("requires a signed-in member before contacting GitHub", async () => {
    const github = vi.spyOn(globalThis, "fetch");
    await expect(convexTest(schema, modules).action(api.issues.create, issue)).rejects.toThrow("Sign in required");
    vi.stubEnv("ALLOWED_EMAIL_DOMAINS", "common-solutions.de");
    const outsider = convexTest(schema, modules).withIdentity({ subject: "eve", email: "eve@example.com" });
    await expect(outsider.action(api.issues.create, issue)).rejects.toThrow();
    expect(github).not.toHaveBeenCalled();
  });

  it("creates a labeled issue with defused mentions and the reporter", async () => {
    const github = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ number: 7, html_url: "https://github.com/studio/editor/issues/7" }, { status: 201 }));
    const member = convexTest(schema, modules).withIdentity({ subject: "alice", name: "Alice" });
    await expect(member.action(api.issues.create, issue)).resolves.toEqual({ number: 7, url: "https://github.com/studio/editor/issues/7" });
    const [url, init] = github.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/studio/editor/issues");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer server-only-token");
    const sent = JSON.parse(String(init?.body));
    expect(sent.labels).toEqual(["bug"]);
    expect(sent.body).not.toContain("@team");
    expect(sent.body).toContain("Alice");
  });

  it("rejects empty drafts and reports GitHub failures without details", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("bad credentials", { status: 401 }));
    const member = convexTest(schema, modules).withIdentity({ subject: "alice" });
    await expect(member.action(api.issues.create, { ...issue, title: " " })).rejects.toThrow("erforderlich");
    await expect(member.action(api.issues.create, issue)).rejects.toThrow("GitHub hat das Issue abgelehnt");
  });
});
