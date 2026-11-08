import { invoke, isTauri } from "@tauri-apps/api/core";
import type { CanvaFormat } from "../types/canva";

export async function importCanvaExport(url: string, format: CanvaFormat): Promise<string | null> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Canva-Export konnte nicht geladen werden.");
  const blob = await response.blob();
  if (blob.size > 100 * 1024 * 1024) throw new Error("Der Export überschreitet das Importlimit von 100 MB.");
  if (isTauri()) return invoke<string>("canva_save_export", { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), extension: format });
  const link = document.createElement("a");
  const objectUrl = URL.createObjectURL(blob);
  link.href = objectUrl;
  link.download = `canva-export.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  return null;
}
