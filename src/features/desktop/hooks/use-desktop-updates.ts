import { check as checkNative, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { useCallback, useEffect, useRef, useState } from "react";
import { announcedReleases } from "@/features/release-notes/lib/releases-between";
import { answersAreRunning, confirmRunningAnswers } from "../lib/background-answers";
import { protectUnsavedProject } from "../lib/project-safety";
import { exportIsRunning, installWithSessionEnded, updateSpaceProblem } from "../lib/update-safety";
import type { EditorSettings } from "@/types/editor-settings";
import type { DesktopUpdates, UpdateState } from "../types/updates";
import { useDesktopInfo } from "./use-desktop-info";

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 60 * 60 * 1000;
const WORK_POLL_MS = 15_000;
const INITIAL_STATE: UpdateState = {
  phase: "idle", version: null, notes: null, releases: [], downloaded: 0, total: null, checkedAt: null, error: null, waitsForWork: false,
};

async function workIsRunning() {
  return answersAreRunning() || await exportIsRunning();
}

async function closeUpdate(update: Update | null) {
  if (!update) return;
  try { await update.close(); }
  catch { console.warn("Die native Update-Ressource konnte nicht freigegeben werden."); }
}

export function useDesktopUpdates(mode: EditorSettings["updates"]["mode"] = "install"): DesktopUpdates {
  const automatic = mode === "install";
  const { data: info } = useDesktopInfo();
  const [state, setState] = useState<UpdateState>(INITIAL_STATE);
  const pending = useRef<Update | null>(null);
  const locked = useRef(false);
  const automaticInstallAttempt = useRef<Update | null>(null);
  const generation = useRef(0);
  const phase = useRef(state.phase);
  phase.current = state.phase;
  const downloadedBytes = useRef(state.downloaded);
  downloadedBytes.current = state.downloaded;

  const check = useCallback(async () => {
    if (locked.current || ["downloaded", "installed"].includes(phase.current)) return;
    if (!info?.updatesConfigured) {
      setState((current) => ({ ...current, phase: "unavailable" }));
      return;
    }
    locked.current = true;
    const revision = generation.current;
    setState((current) => ({ ...current, phase: "checking", error: null }));
    const previous = pending.current;
    pending.current = null;
    await closeUpdate(previous);
    try {
      const update = await checkNative({ timeout: 30_000 });
      if (revision !== generation.current) { await closeUpdate(update); return; }
      pending.current = update;
      setState({ ...INITIAL_STATE, phase: update ? "available" : "current", version: update?.version ?? null,
        notes: update?.body ?? null, releases: update ? announcedReleases(update.rawJson, info.version, update.version) : [], checkedAt: Date.now() });
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "error", error: "Prüfe die Verbindung und versuche es erneut." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, [info]);

  const download = useCallback(async () => {
    const update = pending.current;
    if (!update || locked.current || phase.current !== "available") return;
    locked.current = true;
    const revision = generation.current;
    setState((current) => ({ ...current, phase: "downloading", downloaded: 0, total: null, error: null }));
    try {
      await update.download((event) => {
        if (revision !== generation.current) return;
        if (event.event === "Started") setState((current) => ({ ...current, total: event.data.contentLength ?? null }));
        if (event.event === "Progress") setState((current) => ({ ...current, downloaded: current.downloaded + event.data.chunkLength }));
      }, { timeout: DOWNLOAD_TIMEOUT_MS });
      if (revision === generation.current) setState((current) => ({ ...current, phase: "downloaded" }));
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "available", error: "Download oder Signaturprüfung fehlgeschlagen. Erneut versuchen." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, []);

  const install = useCallback(async () => {
    const update = pending.current;
    if (!update || locked.current || phase.current !== "downloaded") return;
    locked.current = true;
    const revision = generation.current;
    try {
      if (await workIsRunning()) {
        if (revision === generation.current) setState((current) => ({ ...current, waitsForWork: true, error: null }));
        return;
      }
      if (revision !== generation.current) return;
      setState((current) => ({ ...current, phase: "installing", waitsForWork: false, error: null }));
      const spaceProblem = await updateSpaceProblem(downloadedBytes.current);
      if (revision !== generation.current) return;
      if (spaceProblem) {
        setState((current) => ({ ...current, phase: "downloaded", error: spaceProblem }));
        return;
      }
      const proceed = await protectUnsavedProject("Update installieren");
      if (revision !== generation.current) return;
      if (!proceed) {
        setState((current) => ({ ...current, phase: "downloaded" }));
        return;
      }
      if (await workIsRunning()) {
        if (revision === generation.current) setState((current) => ({ ...current, phase: "downloaded", waitsForWork: true }));
        return;
      }
      if (revision !== generation.current) return;
      await installWithSessionEnded(update);
      if (revision !== generation.current) return;
      pending.current = null;
      await closeUpdate(update);
      setState((current) => ({ ...current, phase: "installed" }));
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "downloaded", waitsForWork: false, error: "Installation abgebrochen oder fehlgeschlagen. Projekt speichern und erneut versuchen." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, []);

  const restart = useCallback(async () => {
    if (locked.current || phase.current !== "installed") return;
    locked.current = true;
    const revision = generation.current;
    try {
      if (await exportIsRunning()) {
        setState((current) => ({ ...current, error: "Ein Export läuft noch. Starte die App danach neu." }));
        return;
      }
      if (await confirmRunningAnswers("restart") && await protectUnsavedProject("Neustart") && revision === generation.current) await relaunch();
    } catch { setState((current) => ({ ...current, error: "Neustart fehlgeschlagen. Projekt speichern und die App manuell neu starten." })); }
    finally { locked.current = false; }
  }, []);

  useEffect(() => {
    return () => {
      generation.current += 1;
      locked.current = false;
      automaticInstallAttempt.current = null;
      const update = pending.current;
      pending.current = null;
      void closeUpdate(update);
    };
  }, []);

  useEffect(() => {
    if (!info?.updatesConfigured || mode === "manual") return;
    const run = () => { if (navigator.onLine && document.visibilityState === "visible") void check(); };
    run();
    const timer = window.setInterval(run, CHECK_INTERVAL_MS);
    window.addEventListener("online", run);
    return () => { window.clearInterval(timer); window.removeEventListener("online", run); };
  }, [info, check, mode]);

  useEffect(() => {
    if (automatic && state.phase === "available" && !state.error) void download();
    if (automatic && state.phase === "downloaded" && !state.error && pending.current !== automaticInstallAttempt.current) {
      // A cancelled save prompt must leave installation under the user's control.
      automaticInstallAttempt.current = pending.current;
      void install();
    }
  }, [automatic, state.phase, state.error, download, install]);

  useEffect(() => {
    if (!state.waitsForWork) return;
    const timer = window.setInterval(() => void install(), WORK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [state.waitsForWork, install]);

  return { ...state, check, download, install, restart };
}
