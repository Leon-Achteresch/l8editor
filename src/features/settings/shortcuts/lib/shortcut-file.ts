import { z } from "zod";

export const SHORTCUT_FILE_FORMAT = "l8engine-shortcuts";
const MAX_FILE_LENGTH = 1_000_000;

const shortcutFileSchema = z.object({
  format: z.literal(SHORTCUT_FILE_FORMAT),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  overrides: z.record(z.string(), z.array(z.string())),
});

export function parseShortcutFile(content: unknown) {
  const parsed = shortcutFileSchema.safeParse(content);
  if (!parsed.success) throw new Error("Das ist keine Datei mit Tastenkürzeln von l8editor.");
  return parsed.data;
}

export function readShortcutFile(text: string) {
  if (text.length > MAX_FILE_LENGTH) throw new Error("Die Datei ist zu groß für Tastenkürzel.");
  let content: unknown;
  try { content = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Die Datei ist beschädigt oder keine Datei mit Tastenkürzeln."); }
  return parseShortcutFile(content);
}
