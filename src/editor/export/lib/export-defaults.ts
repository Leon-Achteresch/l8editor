import { DEFAULT_EXPORT_OPTIONS } from "./export-settings";
import type { EditorSettings } from "@/types/editor-settings";
import type { ExportOptions } from "../types/export";

export function exportDefaults({ formats, frameRate, bitrate, ...options }: EditorSettings["export"]): { formats: string[]; options: ExportOptions } {
  return { formats, options: { ...DEFAULT_EXPORT_OPTIONS, ...options, frameRate: frameRate ? String(frameRate) : "", bitrate: String(bitrate) } };
}
