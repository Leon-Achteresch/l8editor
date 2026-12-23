import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "@/lib/toast";
import { z } from "zod";

const AUTOSAVE_EVENT = "engine:autosave";
const TOAST_ID = "autosave-failed";
const reportSchema = z.object({ path: z.string().optional(), error: z.string().optional() });

export function useAutosaveReports() {
  const client = useQueryClient();
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen<unknown>(AUTOSAVE_EVENT, ({ payload }) => {
      const report = reportSchema.safeParse(payload);
      if (disposed || !report.success) return;
      void client.invalidateQueries({ queryKey: ["engine", "backups"] });
      if (report.data.error) toast.error("Automatische Sicherung fehlgeschlagen.", { id: TOAST_ID, description: report.data.error, duration: Infinity, closeButton: true });
      else toast.dismiss(TOAST_ID);
    }).then((stop) => { if (disposed) stop(); else unlisten = stop; }, () => console.error("Berichte zur automatischen Sicherung sind nicht verfügbar."));
    return () => { disposed = true; unlisten?.(); };
  }, [client]);
}
