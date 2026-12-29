import { z } from "zod";
import { readEditorSettings } from "@/lib/editor-settings";
import { uiPreferencesSchema } from "@/stores/ui-store";
import { PORTABLE_ENGINE_KEYS } from "./reset-settings";
import type { SettingsFile } from "../types/settings-file";

const FORMAT = "l8editor-settings";
const VERSION = 1;
const MAX_FILE_LENGTH = 1_000_000;

export function portableEditorSettings(value: unknown) {
  const { playback: _device, ...portable } = readEditorSettings(value);
  return portable;
}

export const settingsFileSchema = z.object({
  format: z.literal(FORMAT),
  version: z.number().int().positive(),
  appearance: uiPreferencesSchema,
  editor: z.unknown().transform(portableEditorSettings),
  engine: z.record(z.string(), z.unknown()).catch({}).transform((values) => Object.fromEntries(Object.entries(values).flatMap(([key, value]) =>
    PORTABLE_ENGINE_KEYS.includes(key) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean") ? [[key, value]] : []))),
  shortcuts: z.object({ name: z.string().max(200), overrides: z.record(z.string(), z.array(z.string())) }).nullable().catch(null),
});

export function settingsFile(content: Omit<SettingsFile, "format" | "version">): SettingsFile {
  return { format: FORMAT, version: VERSION, ...content };
}

export function parseSettingsFile(text: string): SettingsFile {
  if (text.length > MAX_FILE_LENGTH) throw new Error("Die Datei ist zu groß für Einstellungen.");
  let content: unknown;
  try { content = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Die Datei ist beschädigt oder keine Einstellungsdatei."); }
  const parsed = settingsFileSchema.safeParse(content);
  if (!parsed.success) throw new Error("Das ist keine Einstellungsdatei von l8editor.");
  return parsed.data;
}
