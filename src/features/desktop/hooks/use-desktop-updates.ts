import { check as checkNative, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { DesktopSessionContext } from "../lib/session-context";
import { protectUnsavedProject } from "../lib/project-safety";
import type { DesktopUpdates, UpdateState } from "../types/updates";
import { useDesktopInfo } from "./use-desktop-info";

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const INITIAL_STATE: UpdateState = { phase: "idle", version: null, notes: null, downloaded: 0, total: null, checkedAt: null, error: null };

async function closeUpdate(update: Update | null) {
  if (!update) return;
  try { await update.close(); }
  catch { console.warn("Die native Update-Ressource konnte nicht freigegeben werden."); }
}

export function useDesktopUpdates(automatic = true): DesktopUpdates {
  const { data: info } = useDesktopInfo();
  const getToken = useContext(DesktopSessionContext);
  const [state, setState] = useState<UpdateState>(INITIAL_STATE);
  const pending = useRef<Update | null>(null);
  const locked = useRef(false);
  const automaticInstallAttempt = useRef<Update | null>(null);
  const generation = useRef(0);
  const phase = useRef(state.phase);
  phase.current = state.phase;

  const authorize = useCallback(async () => {
    const token = await getToken?.();
    if (!token) throw new Error("Sign in required");
    return { Authorization: `Bearer ${token}` };
  }, [getToken]);

  const check = useCallback(async () => {
    if (locked.current || ["downloaded", "installed"].includes(phase.current)) return;
    if (!info?.updatesConfigured || !getToken) {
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
      const update = await checkNative({ headers: await authorize(), timeout: 30_000 });
      if (revision !== generation.current) { await closeUpdate(update); return; }
      pending.current = update;
      setState({ ...INITIAL_STATE, phase: update ? "available" : "current", version: update?.version ?? null,
        notes: update?.body ?? null, checkedAt: Date.now() });
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "error", error: "Update-Prüfung fehlgeschlagen. Verbindung und Anmeldung prüfen und erneut versuchen." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, [info, getToken, authorize]);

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
      }, { headers: await authorize(), timeout: 120_000 });
      if (revision === generation.current) setState((current) => ({ ...current, phase: "downloaded" }));
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "available", error: "Download oder Signaturprüfung fehlgeschlagen. Erneut versuchen." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, [authorize]);

  const install = useCallback(async () => {
    const update = pending.current;
    if (!update || locked.current || phase.current !== "downloaded") return;
    locked.current = true;
    const revision = generation.current;
    setState((current) => ({ ...current, phase: "installing", error: null }));
    try {
      const proceed = await protectUnsavedProject("Update installieren");
      if (revision !== generation.current) return;
      if (!proceed) {
        setState((current) => ({ ...current, phase: "downloaded" }));
        return;
      }
      await update.install();
      if (revision !== generation.current) return;
      pending.current = null;
      await closeUpdate(update);
      setState((current) => ({ ...current, phase: "installed" }));
    } catch {
      if (revision === generation.current) setState((current) => ({ ...current, phase: "downloaded", error: "Installation abgebrochen oder fehlgeschlagen. Projekt speichern und erneut versuchen." }));
    } finally { if (revision === generation.current) locked.current = false; }
  }, []);

  const restart = useCallback(async () => {
    if (locked.current || phase.current !== "installed") return;
    locked.current = true;
    const revision = generation.current;
    try { if (await protectUnsavedProject("Neustart") && revision === generation.current) await relaunch(); }
    catch { setState((current) => ({ ...current, error: "Neustart fehlgeschlagen. Projekt speichern und die App manuell neu starten." })); }
    finally { locked.current = false; }
  }, []);

  useEffect(() => {
    phase.current = "idle";
    setState(INITIAL_STATE);
    return () => {
      generation.current += 1;
      locked.current = false;
      automaticInstallAttempt.current = null;
      const update = pending.current;
      pending.current = null;
      void closeUpdate(update);
    };
  }, [getToken]);

  useEffect(() => {
    if (!info?.updatesConfigured || !getToken) return;
    const run = () => { if (navigator.onLine && document.visibilityState === "visible") void check(); };
    run();
    const timer = window.setInterval(run, CHECK_INTERVAL_MS);
    window.addEventListener("online", run);
    return () => { window.clearInterval(timer); window.removeEventListener("online", run); };
  }, [info, getToken, check]);

  useEffect(() => {
    if (automatic && state.phase === "available" && !state.error) void download();
    if (automatic && state.phase === "downloaded" && !state.error && pending.current !== automaticInstallAttempt.current) {
      // A cancelled save prompt must leave installation under the user's control.
      automaticInstallAttempt.current = pending.current;
      void install();
    }
  }, [automatic, state.phase, state.error, download, install]);

  return { ...state, check, download, install, restart };
}
