import { z } from "zod";
import type { StudioSettings } from "../types/studio-settings";

const STORAGE_KEY = "l8editor:studio-settings";
const DEFAULTS: StudioSettings = { approval: "ask", effort: null };
const settingsSchema = z.object({ approval: z.enum(["ask", "auto"]), effort: z.enum(["low", "medium", "high"]).nullable() });

export function readSettings(): StudioSettings {
  try {
    const stored = settingsSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    return stored.success ? stored.data : DEFAULTS;
  } catch { return DEFAULTS; }
}

export function storeSettings(settings: StudioSettings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { return; }
}
