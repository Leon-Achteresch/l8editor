import type { z } from "zod";
import type { engineSettingsSchema } from "../lib/engine-settings";

export type EngineSettings = z.infer<typeof engineSettingsSchema>;
export type EngineSettingValues = Record<string, string | number | boolean>;
