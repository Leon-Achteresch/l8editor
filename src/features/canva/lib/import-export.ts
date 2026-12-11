import { invoke } from "@tauri-apps/api/core";
import type { CanvaFormat } from "../types/canva";

export function importCanvaExport(url: string, format: CanvaFormat): Promise<string> {
  return invoke<string>("canva_save_export", { url, extension: format });
}
