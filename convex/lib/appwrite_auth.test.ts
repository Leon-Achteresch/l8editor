import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { exchangeAppwriteToken } from "./appwrite_auth";

const account = { $id: "alice", email: "alice@example.com", emailVerification: true, status: true, name: "Alice" };
const issuer = "https://test.convex.site";
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
beforeAll(async () => { keys = await generateKeyPair("RS256", { extractable: true }); });
beforeEach(async () => {
  vi.stubEnv("ALLOWED_EMAIL_DOMAINS", "");
  vi.stubEnv("ALLOWED_EMAILS", "");
  vi.stubEnv("APPWRITE_PROJECT_ID", "test-project");
  vi.stubEnv("APPWRITE_ENDPOINT", "https://fra.cloud.appwrite.io/v1");
  vi.stubEnv("CONVEX_SITE_URL", issuer);
  vi.stubEnv("APPWRITE_AUTH_PRIVATE_KEY", await exportPKCS8(keys.privateKey));
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => Response.json(account)));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const request = () => new Request(`${issuer}/auth/appwrite/token`, { method: "POST", headers: { Authorization: "Bearer header.payload.signature" } });

it("exchanges only an active verified Appwrite account for a short, audience-bound Convex JWT", async () => {
  const response = await exchangeAppwriteToken(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const result = await response.json();
  const { payload, protectedHeader } = await jwtVerify(result.token, keys.publicKey, { algorithms: ["RS256"], issuer, audience: "l8editor" });
  expect(protectedHeader.kid).toBe("appwrite-1");
  expect(payload.sub).toBe("appwrite:test-project:alice");
  expect(payload.email_verified).toBe(true);
  expect(Number(payload.exp) - Number(payload.iat)).toBe(300);
  expect(result.userId).toBe("alice");
  expect(fetch).toHaveBeenCalledWith("https://fra.cloud.appwrite.io/v1/account", expect.objectContaining({ headers: { "X-Appwrite-Project": "test-project", "X-Appwrite-JWT": "header.payload.signature" }, redirect: "error" }));
  await expect(jwtVerify(result.token, keys.publicKey, { audience: "another-app" })).rejects.toThrow();
});
it.each([
  [{ ...account, emailVerification: false }, 200],
  [{ ...account, status: false }, 200],
  [{ ...account, $id: "" }, 200],
  [{ type: "user_jwt_invalid", message: "private details" }, 401],
  [{ type: "user_session_not_found" }, 401],
])("rejects unverified, disabled, malformed, expired and revoked accounts", async (body, status) => {
  vi.mocked(fetch).mockResolvedValue(Response.json(body, { status }));
  const response = await exchangeAppwriteToken(request());
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ type: "user_unauthorized" });
});
it("rejects malformed credentials before making a provider request", async () => {
  expect((await exchangeAppwriteToken(new Request(issuer))).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});
it("does not erase a local session or leak secrets when the provider is unavailable", async () => {
  vi.mocked(fetch).mockRejectedValue(new Error("sensitive connection details"));
  const response = await exchangeAppwriteToken(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ type: "auth_unavailable" });
});
it("refuses a configured endpoint outside Appwrite Cloud", async () => {
  vi.stubEnv("APPWRITE_ENDPOINT", "https://evil.example/v1");
  expect((await exchangeAppwriteToken(request())).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});

it("enforces beta membership before issuing a backend token", async () => {
  vi.stubEnv("ALLOWED_EMAIL_DOMAINS", "company.example");
  expect((await exchangeAppwriteToken(request())).status).toBe(403);
  vi.stubEnv("ALLOWED_EMAILS", "alice@example.com");
  expect((await exchangeAppwriteToken(request())).status).toBe(200);
});
