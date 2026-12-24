import { isTauri } from "@tauri-apps/api/core";
import { message } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { fileName } from "@/lib/file-name";

const REPLACE = "Ersetzen";
const existingSchema = z.object({ count: z.number().int().nonnegative(), paths: z.array(z.string()) });

function question(count: number, names: string[]) {
  if (count === 1) return `„${names[0]}“ gibt es schon. Ersetzen? Die alte Datei bleibt, bis die neue fertig ist.`;
  const more = count - names.length;
  const list = [...names, ...(more > 0 ? [`und ${more} weitere`] : [])].join("\n");
  return `${count} Dateien gibt es schon. Ersetzen? Die alten bleiben, bis die neuen fertig sind.\n\n${list}`;
}

export async function confirmReplacement(request: Record<string, unknown>) {
  if (!isTauri()) return true;
  const existing = existingSchema.parse(await engineCall("l8.existingOutputs", request));
  if (!existing.count) return true;
  const choice = await message(question(existing.count, existing.paths.map(fileName)), {
    title: "Vorhandene Dateien", kind: "warning", buttons: { ok: REPLACE, cancel: "Abbrechen" },
  });
  return choice === REPLACE;
}
