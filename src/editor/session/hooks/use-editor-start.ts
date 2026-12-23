import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/lib/error-message";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { parseRecentProjects, RECENT_PROJECTS_KEY } from "../../overview/lib/recent-projects";
import { finishStartReport, loadStartReport } from "../lib/start-report";
import { restoreBackup } from "../lib/restore-backup";
import type { EditorSessionProps, StartReport } from "../types/editor-session";

const UNEXPECTED_END = "Die App wurde mit deinem letzten Projekt nicht normal beendet. Öffne es hier.";
const START_FAILED = "Die Prüfung nach dem Start ist fehlgeschlagen.";

export function useEditorStart({ snapshot, execute, onOverview }: EditorSessionProps) {
  const started = useRef(false);
  const crashed = useRef<StartReport["crashed"]>(null);
  const [recovery, setRecovery] = useState<StartReport["recovery"]>(null);
  const connected = snapshot !== null;
  const showStartScreen = useEffectEvent(async () => {
    if (isTauri() && await invoke<unknown>("handover_received") === true) return;
    if (!snapshot || snapshot.project.path || snapshot.project.dirty || snapshot.project.items.length) return;
    const { startScreen } = useEditorSettings.getState().general;
    if (startScreen === "overview") onOverview();
    if (startScreen !== "last") return;
    const last = parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY))[0];
    if (!last) return;
    if (last.path === crashed.current) { onOverview(UNEXPECTED_END); return; }
    void execute("file.open", { path: last.path });
  });
  const start = useEffectEvent(async () => {
    try {
      const report = isTauri() ? await loadStartReport() : { damaged: false, crashed: null, recovery: null };
      crashed.current = report.crashed;
      if (report.damaged) toast.warning("Die Einstellungen waren beschädigt und stehen wieder auf Standard.", { description: "Eine Kopie der alten Datei liegt im Einstellungsordner.", duration: Infinity, closeButton: true });
      if (report.recovery) { setRecovery(report.recovery); return; }
      if (report.damaged) await finishStartReport();
    } catch (cause) { toast.error(errorMessage(cause, START_FAILED)); }
    await showStartScreen().catch((cause: unknown) => toast.error(errorMessage(cause, START_FAILED)));
  });
  useEffect(() => {
    if (!connected || started.current) return;
    started.current = true;
    void start();
  }, [connected]);
  const answer = async (restore: boolean) => {
    if (!recovery) return;
    try {
      if (restore && !await restoreBackup(execute, recovery)) return;
      await finishStartReport();
      setRecovery(null);
      if (!restore) await showStartScreen();
    } catch (cause) { toast.error(errorMessage(cause, "Die Sicherung konnte nicht geöffnet werden.")); }
  };
  return { recovery, answer };
}
