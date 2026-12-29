import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import type { EngineSettingValues } from "../types/engine-settings";

export const engineSettingsSchema = z.object({
  general: z.object({ undoLevels: z.number(), createLayersAtCompStart: z.boolean() }),
  startup: z.object({ offerCrashRecovery: z.boolean() }),
  project: z.object({ compactProjectFiles: z.boolean() }),
  autoSave: z.object({ enabled: z.boolean(), intervalMinutes: z.number(), maxVersions: z.number(), location: z.string(), folder: z.string(), saveOnRenderStart: z.boolean() }),
  import: z.object({ stillFootage: z.string(), stillSeconds: z.number() }),
  export: z.object({ defaultOutputFolder: z.string() }),
  disk: z.object({ diskCacheEnabled: z.boolean(), diskCacheMaxGb: z.number(), diskCacheFolder: z.string() }),
  memory: z.object({ ramReservedGb: z.number(), layerCacheMb: z.number(), mediaCacheMb: z.number(), reduceCacheWhenLow: z.boolean() }),
  preview: z.object({ spacebar: z.object({ moveTimeToPreviewTime: z.boolean(), resolution: z.string(), skip: z.number(), preRoll: z.number(), postRoll: z.number() }) }),
});

export const ENGINE_SETTINGS_KEY = ["engine", "settings"] as const;

export async function loadEngineSettings() {
  return engineSettingsSchema.parse(await engineCall("prefs.get"));
}

export function engineValue(settings: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((value, part) =>
    typeof value === "object" && value !== null && Object.hasOwn(value, part) ? Reflect.get(value, part) : undefined, settings);
}

export function withEngineValues<T>(settings: T, values: Record<string, unknown>): T {
  const next = structuredClone(settings);
  for (const [key, value] of Object.entries(values)) {
    const parts = key.split(".");
    const last = parts.pop();
    const parent = parts.length ? engineValue(next, parts.join(".")) : next;
    if (last && typeof parent === "object" && parent !== null) Reflect.set(parent, last, value);
  }
  return next;
}

export function pickEngineValues(settings: unknown, keys: readonly string[]) {
  const values: EngineSettingValues = {};
  for (const key of keys) {
    const value = engineValue(settings, key);
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") values[key] = value;
  }
  return values;
}
