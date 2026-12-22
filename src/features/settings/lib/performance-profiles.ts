import { engineValue } from "./engine-settings";
import type { EngineSettings } from "../types/engine-settings";
import type { PerformanceProfile } from "../types/performance-profile";

const GIGABYTE = 1024 ** 3;
const SMALL_MEMORY_BYTES = 9 * GIGABYTE;
const LARGE_MEMORY_BYTES = 28 * GIGABYTE;

export const PERFORMANCE_PROFILES: readonly PerformanceProfile[] = [
  { value: "light", label: "Schwacher PC", values: {
    "memory.layerCacheMb": 256, "memory.mediaCacheMb": 256, "memory.ramReservedGb": 4,
    "preview.spacebar.resolution": "half", "preview.spacebar.skip": 1 } },
  { value: "balanced", label: "Ausgewogen", values: {
    "memory.layerCacheMb": 1024, "memory.mediaCacheMb": 1024, "memory.ramReservedGb": 6,
    "preview.spacebar.resolution": "auto", "preview.spacebar.skip": 0 } },
  { value: "strong", label: "Starker PC", values: {
    "memory.layerCacheMb": 4096, "memory.mediaCacheMb": 4096, "memory.ramReservedGb": 8,
    "preview.spacebar.resolution": "full", "preview.spacebar.skip": 0 } },
];

export function currentProfile(settings: EngineSettings) {
  return PERFORMANCE_PROFILES.find((profile) => Object.entries(profile.values).every(([key, value]) => engineValue(settings, key) === value));
}

export function recommendedProfile(totalBytes: number | null | undefined) {
  if (!totalBytes) return undefined;
  const value = totalBytes < SMALL_MEMORY_BYTES ? "light" : totalBytes > LARGE_MEMORY_BYTES ? "strong" : "balanced";
  return PERFORMANCE_PROFILES.find((profile) => profile.value === value);
}
