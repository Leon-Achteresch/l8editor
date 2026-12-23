import { invoke } from "@tauri-apps/api/core";
import type { Update } from "@tauri-apps/plugin-updater";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { loadRenderQueue } from "@/editor/timeline/lib/render-queue";

const MEGABYTE = 1024 * 1024;
const missingSpaceSchema = z.number().nonnegative().nullable();

export async function exportIsRunning(): Promise<boolean> {
  return (await loadRenderQueue()).rendering;
}

export async function updateSpaceProblem(download: number): Promise<string | null> {
  const missing = missingSpaceSchema.parse(await invoke<unknown>("update_missing_space", { download }));
  return missing ? `Zu wenig Speicherplatz für das Update. Bitte noch ${Math.ceil(missing / MEGABYTE)} MB freigeben und erneut versuchen.` : null;
}

export async function installWithSessionEnded(update: Pick<Update, "install">) {
  await engineCall("l8.endSession", { ended: true });
  try { await update.install(); }
  finally { await engineCall("l8.endSession", { ended: false }); }
}
