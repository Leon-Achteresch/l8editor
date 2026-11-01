import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall, frameSchema } from "../lib/engine";
import { changesShortcutBindings, editorStateSchema, preservesEditorFrame } from "../lib/editor-state";
import type { ShortcutBinding } from "../types/shortcuts";
import type { EditorState, EngineCommand, Snapshot } from "../types/editor";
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
  const frameCurrent = useRef(false);
  const bindingsLoaded = useRef(false);
  const applyState = useCallback((state: EditorState) => {
    const next = state.snapshot;
    const compChanged = currentSnapshot.current?.comp?.id !== next.comp?.id;
    if (compChanged) { setFrame(null); frameCurrent.current = false; }
    setSnapshot(next);
    currentSnapshot.current = next;
    setCommands(state.commands);
    if (state.bindings) {
      setBindings(state.bindings.commands);
      bindingsLoaded.current = true;
    }
    if (state.frame) { setFrame(state.frame.src); frameCurrent.current = true; }
    else if (state.error) frameCurrent.current = false;
    if (state.error) setError(state.error);
  }, []);
  const refresh = useCallback(async (refreshBindings: boolean) => {
    const state = editorStateSchema.parse(await engineCall("l8.editorState", { bindings: !bindingsLoaded.current || refreshBindings }));
    applyState(state);
    if (!state.snapshot.comp) return;
    const image = frameSchema.parse(await engineCall("l8.frame", { time: state.snapshot.project.time }));
    setFrame(image.src);
    frameCurrent.current = true;
  }, [applyState]);
  const execute = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    if (locked.current) return false;
    locked.current = true;
    const preservePreview = preservesEditorFrame(command, params);
    if (!preservePreview && !/^(time\.|layer\.select$|keys\.select$|project\.summary$)/.test(command)) {
      setPreviewRevision((revision) => revision + 1);
    }
    setBusy(true);
    setError(null);
    try {
      const resolved = isTauri() ? await resolveFileCommand(command, params, currentSnapshot.current?.project.path) : params;
      if (!resolved) return false;
      if (isTauri() && ["file.open", "file.openDemoProject", "file.newProject", "file.revert"].includes(command) && !await protectUnsavedProject("Projekt wechseln", true)) return false;
      const importParams = command === "file.import" ? { addToComp: Boolean(currentSnapshot.current?.comp), ...resolved } : resolved;
      const previous = currentSnapshot.current;
      const state = editorStateSchema.parse(await engineCall("l8.editorUpdate", {
        command, params: importParams, render: !preservePreview || !frameCurrent.current,
        bindings: !bindingsLoaded.current || changesShortcutBindings(command),
        previous: { comp: previous?.comp?.id ?? null, time: previous?.project.time ?? null },
      }));
      applyState(state);
      return !state.error;
    } catch (cause) {
      frameCurrent.current = false;
      setError(cause instanceof Error ? cause.message : String(cause));
      // A failed operation can still have produced an engine-side change.
      try { await refresh(changesShortcutBindings(command)); } catch { /* The original failure remains visible. */ }
      return false;
    } finally { locked.current = false; setBusy(false); }
  }, [applyState, refresh]);
  useEffect(() => { void execute("project.summary"); }, [execute]);
  useEffect(() => {
    if (!snapshot || busy) return;
    return registerDesktopCommands((command, params) => { void execute(command, params); });
  }, [execute, snapshot, busy]);
  return { snapshot, commands, bindings, frame, error, busy, execute, previewRevision };
}
