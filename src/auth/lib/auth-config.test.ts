import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

it.each([true, false])("disables remote services in production=%s even with configured authentication", async (production) => {
  vi.stubEnv("PROD", production);
  vi.stubEnv("VITE_REQUIRE_AUTH", "true");
  const config = await import("./auth-config");
  expect(config.LOCAL_ONLY).toBe(true);
  expect(config.AUTH_ENABLED).toBe(false);
});
