import { save } from "@tauri-apps/plugin-dialog";
import { toast } from "@/lib/toast";
import { FRAME_EXPORT_FILTERS, frameExportCommand, frameExportFileName } from "../lib/frame-export";
import type { FrameExportOptions } from "../types/frame-export";

export function useFrameExport({ comp, time, execute }: FrameExportOptions) {
  return async () => {
    if (!comp) return false;
    let path: string | null;
    try {
      path = await save({ title: "Standbild exportieren", filters: FRAME_EXPORT_FILTERS, defaultPath: frameExportFileName(comp, time) });
    } catch {
      toast.error("Der Speichern-Dialog ließ sich nicht öffnen.");
      return false;
    }
    if (!path) return false;
    const command = frameExportCommand(path);
    if (!command) {
      toast.error("Bitte als PNG, PSD oder EXR speichern.");
      return false;
    }
    return execute(command, { path, time });
  };
}
