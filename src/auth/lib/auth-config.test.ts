import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

it("requires sign-in in production even if the development switch is disabled", async () => {
  vi.stubEnv("PROD", true);
  vi.stubEnv("VITE_REQUIRE_AUTH", "false");
  expect((await import("./auth-config")).AUTH_ENABLED).toBe(true);
});

it("allows development to opt into the authenticated flow", async () => {
  vi.stubEnv("PROD", false);
  vi.stubEnv("VITE_REQUIRE_AUTH", "true");
  expect((await import("./auth-config")).AUTH_ENABLED).toBe(true);
});
