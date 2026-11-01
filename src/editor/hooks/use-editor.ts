import { reportError, trackEvent } from "@/features/telemetry/lib/telemetry";
import { useCallback, useEffect, useRef, useState } from "react";
import { commandsSchema, engineCall, frameSchema, snapshotSchema } from "../lib/engine";
import { shortcutTableSchema } from "../lib/shortcuts";
import type { ShortcutBinding } from "../types/shortcuts";
import type { EngineCommand, Snapshot } from "../types/editor";
import { isTauri } from "@tauri-apps/api/core";
import { resolveFileCommand } from "@/features/desktop/lib/file-dialogs";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { registerDesktopCommands } from "@/features/desktop/lib/editor-commands";

export function useEditor() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [commands, setCommands] = useState<EngineCommand[]>([]);
  const [bindings, setBindings] = useState<ShortcutBinding[]>([]);
  const [frame, setFrame] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const locked = useRef(false);
  const currentSnapshot = useRef<Snapshot | null>(null);
  const renderedComp = useRef<number | undefined>(undefined);
  const refresh = useCallback(async (renderPreview = true) => {
    const next = snapshotSchema.parse(await engineCall("l8.snapshot"));
    if (renderedComp.current !== next.comp?.id) setFrame(null);
    renderedComp.current = next.comp?.id;
    setSnapshot(next);
    currentSnapshot.current = next;
    setCommands(commandsSchema.parse(await engineCall("command.list")));
    setBindings(shortcutTableSchema.parse(await engineCall("shortcuts.list", { assigned: true })).commands);
    if (!next.comp || !renderPreview) return;
    const image = frameSchema.parse(await engineCall("l8.frame", { time: next.project.time }));
    setFrame(image.src);
  }, []);
  const execute = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    if (locked.current) return false;
    locked.current = true;
    const preservePreview = command === "renderQueue.export" || command === "renderQueue.stop" || (command === "renderQueue.render" && params.wait === false);
    if (!preservePreview && !/^(time\.|layer\.select$|keys\.select$|project\.summary$)/.test(command)) {
      setPreviewRevision((revision) => revision + 1);
    }
    const started = performance.now();
    trackEvent("editor_command_started", { command });
    setBusy(true);
    setError(null);
    try {
      const resolved = isTauri() ? await resolveFileCommand(command, params, currentSnapshot.current?.project.path) : params;
      if (!resolved) { trackEvent("editor_command_cancelled", { command }); return false; }
      if (isTauri() && ["file.open", "file.openDemoProject", "file.newProject", "file.revert"].includes(command) && !await protectUnsavedProject("Projekt wechseln", true)) return false;
      const importParams = command === "file.import" ? { addToComp: Boolean(currentSnapshot.current?.comp), ...resolved } : resolved;
      await engineCall(command, importParams);
      await refresh(!preservePreview);
      trackEvent("editor_command_completed", { command, duration_ms: Math.round(performance.now() - started) });
      return true;
    } catch (cause) {
      reportError(cause, "editor_command", { command, duration_ms: Math.round(performance.now() - started) });
      trackEvent("editor_command_failed", { command });
      setError(cause instanceof Error ? cause.message : String(cause));
      // A failed operation can still have produced an engine-side change.
      try { await refresh(!preservePreview); } catch { /* The original failure remains visible. */ }
      return false;
    } finally { locked.current = false; setBusy(false); }
  }, [refresh]);
  useEffect(() => { void execute("project.summary"); }, [execute]);
  useEffect(() => {
    if (!snapshot || busy) return;
    return registerDesktopCommands((command, params) => { void execute(command, params); });
  }, [execute, snapshot, busy]);
  return { snapshot, commands, bindings, frame, error, busy, execute, previewRevision };
}
