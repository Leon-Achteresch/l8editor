import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { message } from "@tauri-apps/plugin-dialog";
import { exit } from "@tauri-apps/plugin-process";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { isProjectFile } from "../lib/project-files";
import { droppedReference } from "@/features/ai-chat/reference/lib/reference-drop";
import { editorOwnsKeyboard } from "@/editor/shortcuts/lib/shortcuts";
import { studioTakesDrops } from "@/features/studio/lib/studio-drop";
import { dispatchDesktopCommand } from "../lib/editor-commands";
import { confirmBackgroundAnswers } from "../lib/background-answers";
import { confirmRunningExport } from "../lib/confirm-running-export";
import { protectUnsavedProject } from "../lib/project-safety";
import { ProjectBusyError } from "../lib/project-busy-error";
import { ProjectSaveError } from "../lib/project-save-error";
import { startReport } from "@/features/feedback/lib/start-report";

const QUIT_READY_TIMEOUT_MS = 5_000;
const QUIT_UNSAVED = "Ohne Speichern beenden";
const actionSchema = z.enum(["file.open", "file.save", "file.saveAs", "file.import", "edit.undo", "edit.redo", "desktop.quit", "desktop.settings", "desktop.updates", "help.report"]);

export function useNativeShell(checkUpdates: () => Promise<void>, installing: boolean, active = true) {
  const check = useRef(checkUpdates);
  const blocked = useRef(installing);
  const sessionActive = useRef(active);
  check.current = checkUpdates;
  blocked.current = installing;
  sessionActive.current = active;

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let quitting = false;
    const subscriptions: (() => void)[] = [];
    const report = () => { void message("Die Desktop-Aktion ist fehlgeschlagen. Projekt prüfen und erneut versuchen.", { title: "l8editor", kind: "error" })
      .catch(() => console.error("Die native Fehlermeldung konnte nicht angezeigt werden.")); };
    const quitUnsaved = async (cause: unknown) => {
      const reason = cause instanceof ProjectBusyError
        ? "Ein Dialog oder Auftrag ist noch aktiv, daher wurde das Projekt noch nicht geprüft."
        : cause instanceof ProjectSaveError ? cause.summary
        : "Das Projekt konnte vor dem Beenden nicht geprüft werden.";
      const choice = await message(`${reason} Beim Beenden gehen ungespeicherte Änderungen verloren.`, {
        title: "l8editor", kind: "warning", buttons: { ok: QUIT_UNSAVED, cancel: "Abbrechen" },
      });
      return choice === QUIT_UNSAVED;
    };
    const quit = async () => {
      if (disposed || quitting || blocked.current) return;
      quitting = true;
      try {
        let ready: boolean;
        try { ready = await confirmRunningExport(QUIT_READY_TIMEOUT_MS) && await confirmBackgroundAnswers() && await protectUnsavedProject("Beenden", true, { readyTimeoutMs: QUIT_READY_TIMEOUT_MS }); }
        catch (cause) { ready = !disposed && await quitUnsaved(cause); }
        if (ready && !disposed && !blocked.current) await exit(0);
      }
      catch { if (!disposed) report(); }
      finally { quitting = false; }
    };
    const subscribe = async (subscription: Promise<() => void>) => {
      try { const unlisten = await subscription; if (disposed) unlisten(); else subscriptions.push(unlisten); }
      catch { if (!disposed) report(); }
    };
    void subscribe(listen<unknown>("desktop:action", ({ payload }) => {
      if (disposed) return;
      const action = actionSchema.safeParse(payload);
      if (!action.success || blocked.current) return;
      if (action.data === "desktop.quit") { void quit(); return; }
      if (!sessionActive.current) return;
      if (action.data === "desktop.settings" || action.data === "desktop.updates") {
        window.location.hash = action.data === "desktop.updates" ? "/settings/desktop" : "/settings/general";
        if (action.data === "desktop.updates") void check.current();
        return;
      }
      if (action.data === "help.report") { startReport({ error: null }); return; }
      if (action.data === "edit.undo" || action.data === "edit.redo") {
        if (document.activeElement?.closest('input, textarea, [contenteditable="true"]')) {
          document.execCommand(action.data === "edit.undo" ? "undo" : "redo");
          return;
        }
        if (!editorOwnsKeyboard(action.data)) return;
      }
      dispatchDesktopCommand(action.data);
    }));
    void subscribe(getCurrentWindow().onCloseRequested((event) => {
      if (disposed) return;
      event.preventDefault(); void quit();
    }));
    void subscribe(getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (disposed || !sessionActive.current || payload.type !== "drop" || blocked.current) return;
      const paths = z.array(z.string().min(1)).min(1).safeParse(payload.paths);
      if (!paths.success || droppedReference(paths.data, payload.position)) return;
      if (paths.data.some(isProjectFile)) {
        if (paths.data.length === 1) dispatchDesktopCommand("file.open", { path: paths.data[0] });
        else void message("Projektdateien bitte einzeln öffnen.", { title: "l8editor", kind: "info" }).catch(report);
        return;
      }
      if (!studioTakesDrops()) dispatchDesktopCommand("file.import", { paths: paths.data });
    }));
    return () => { disposed = true; subscriptions.forEach((unlisten) => unlisten()); };
  }, []);
}
