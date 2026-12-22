import { expect, it } from "vitest";
import { currentProfile, PERFORMANCE_PROFILES, recommendedProfile } from "./performance-profiles";
import { withEngineValues } from "./engine-settings";
import { TEST_ENGINE_SETTINGS } from "../test/engine-settings";

const GIGABYTE = 1024 ** 3;

it("recommends a profile for the installed memory", () => {
  expect(recommendedProfile(8 * GIGABYTE)?.value).toBe("light");
  expect(recommendedProfile(16 * GIGABYTE)?.value).toBe("balanced");
  expect(recommendedProfile(32 * GIGABYTE)?.value).toBe("strong");
  expect(recommendedProfile(null)).toBeUndefined();
});

it("recognises an applied profile until one of its values changes", () => {
  for (const profile of PERFORMANCE_PROFILES) expect(currentProfile(withEngineValues(TEST_ENGINE_SETTINGS, profile.values))).toBe(profile);
  const changed = withEngineValues(withEngineValues(TEST_ENGINE_SETTINGS, PERFORMANCE_PROFILES[0]?.values ?? {}), { "memory.layerCacheMb": 300 });
  expect(currentProfile(changed)).toBeUndefined();
});
