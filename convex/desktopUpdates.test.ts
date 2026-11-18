import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
beforeEach(() => {
  vi.stubEnv("ALLOWED_EMAILS", "");
  vi.stubEnv("ALLOWED_EMAIL_DOMAINS", "company.de");
});
afterEach(() => vi.unstubAllEnvs());
const member = { subject: "member", email: "member@company.de", emailVerified: true };
const checkUrl = "/desktop/updates/check?target=darwin&arch=aarch64&current=0.1.0";
async function published() {
  const backend = convexTest(schema, modules);
  const storageId = await backend.run((ctx) => ctx.storage.store(new Blob(["signed binary"])));
  const assets = ["darwin-aarch64", "darwin-x86_64", "windows-x86_64", "linux-x86_64"].map((platform) => ({ platform, storageId, installerId: storageId, signature: "signature" }));
  await backend.mutation(internal.desktopReleases.publish, { version: "0.2.0", notes: "Release", assets });
  return { backend, assets };
}
it("authenticates checks and enforces member access", async () => {
  const { backend } = await published();
  expect((await backend.fetch("/desktop/updates/check")).status).toBe(401);
  expect((await backend.withIdentity({ subject: "outsider", email: "a@example.com", emailVerified: true }).fetch(checkUrl)).status).toBe(403);
  expect((await backend.withIdentity({ ...member, emailVerified: false }).fetch(checkUrl)).status).toBe(403);
  vi.stubEnv("ALLOWED_EMAIL_DOMAINS", ", ");
  expect((await backend.withIdentity(member).fetch(checkUrl)).status).toBe(403);
});
it("serves signed updates from Convex Storage without a GitHub request", async () => {
  const { backend } = await published();
  const response = await backend.withIdentity(member).fetch(checkUrl);
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data).toMatchObject({ version: "0.2.0", signature: "signature" });
  expect(data.url).not.toContain("github.com");
});
it("rejects invalid checks and returns 204 before the first release", async () => {
  const backend = convexTest(schema, modules).withIdentity(member);
  expect((await backend.fetch("/desktop/updates/check?target=invalid")).status).toBe(400);
  expect((await backend.fetch(checkUrl)).status).toBe(204);
  expect((await backend.fetch("/downloads")).status).toBe(404);
});
it("does not expose release installers through public download routes", async () => {
  const { backend } = await published();
  expect((await backend.fetch("/downloads")).status).toBe(404);
  expect((await backend.fetch("/desktop/updates/download?platform=windows-x86_64&version=0.2.0")).status).toBe(404);
});
it("refuses incomplete releases and preserves published versions", async () => {
  const { backend, assets } = await published();
  await expect(backend.mutation(internal.desktopReleases.publish, { version: "0.3.0", notes: "", assets: assets.slice(1) })).rejects.toThrow("four platforms");
  await expect(backend.mutation(internal.desktopReleases.publish, { version: "0.2.0", notes: "", assets })).rejects.toThrow("immutable");
});
it("rejects missing signatures and empty files", async () => {
  const { backend, assets } = await published();
  await expect(backend.mutation(internal.desktopReleases.publish, { version: "0.3.0", notes: "", assets: assets.map((a) => ({ ...a, signature: "" })) })).rejects.toThrow("signature");
  const empty = await backend.run((ctx) => ctx.storage.store(new Blob([])));
  await expect(backend.mutation(internal.desktopReleases.publish, { version: "0.3.0", notes: "", assets: assets.map((a) => ({ ...a, storageId: empty })) })).rejects.toThrow("Missing release file");
});
