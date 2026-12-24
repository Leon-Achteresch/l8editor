import { invoke } from "@tauri-apps/api/core";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";

const VIEWABLE = /\.(mp4|mov|webm|gif|wav|aiff?)$/i;

export function canViewExport(path: string) {
  return VIEWABLE.test(path);
}

export async function openExport(path: string, folder: boolean) {
  try { await invoke("open_export", { path, folder }); }
  catch (cause) { toast.error(errorMessage(cause, "Die Datei lässt sich nicht öffnen.")); }
}
