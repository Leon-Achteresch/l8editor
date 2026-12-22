import type { z } from "zod";
import type { settingsFileSchema } from "../lib/settings-file";

export type SettingsFile = z.infer<typeof settingsFileSchema>;
