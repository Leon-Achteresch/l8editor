import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";

export const shortcutListSchema = z.object({
  preset: z.string(),
  presets: z.array(z.string()),
  commands: z.array(z.object({
    key: z.string(), command: z.string(), params: z.record(z.string(), z.unknown()).nullish(), label: z.string(),
    path: z.array(z.string()), scope: z.string(), defaults: z.array(z.string()), keys: z.array(z.string()),
  })),
});

export const SHORTCUTS_KEY = ["engine", "shortcuts"] as const;

export async function loadShortcuts() {
  return shortcutListSchema.parse(await engineCall("shortcuts.list"));
}
