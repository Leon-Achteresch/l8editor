import { useCallback, useEffect, useRef, useState } from "react";
import { commandsSchema, engineCall, frameSchema, snapshotSchema } from "../lib/engine";
import { shortcutTableSchema } from "../lib/shortcuts";
import type { ShortcutBinding } from "../types/shortcuts";
import type { EngineCommand, Snapshot } from "../types/editor";

export function useEditor() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [commands, setCommands] = useState<EngineCommand[]>([]);
  const [bindings, setBindings] = useState<ShortcutBinding[]>([]);
  const [frame, setFrame] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [result, setResult] = useState<unknown>(null);
  const locked = useRef(false);
  const renderedComp = useRef<number | undefined>(undefined);
  const refresh = useCallback(async () => {
    const next = snapshotSchema.parse(await engineCall("l8.snapshot"));
    if (renderedComp.current !== next.comp?.id) setFrame(null);
    renderedComp.current = next.comp?.id;
    setSnapshot(next);
    setCommands(commandsSchema.parse(await engineCall("command.list")));
    setBindings(shortcutTableSchema.parse(await engineCall("shortcuts.list", { assigned: true })).commands);
    if (!next.comp) return;
    const image = frameSchema.parse(await engineCall("l8.frame", { time: next.project.time }));
    setFrame(image.src);
  }, []);
  const execute = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    if (locked.current) return false;
    locked.current = true;
    if (!/^(time\.|layer\.select$|keys\.select$|project\.summary$)/.test(command)) {
      setPreviewRevision((revision) => revision + 1);
    }
    setBusy(true);
    setError(null);
    try {
      setResult(await engineCall(command, params));
      await refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      // A failed operation can still have produced an engine-side change.
      try { await refresh(); } catch { /* The original failure remains visible. */ }
      return false;
    } finally { locked.current = false; setBusy(false); }
  }, [refresh]);
  useEffect(() => { void execute("project.summary"); }, [execute]);
  return { snapshot, commands, bindings, frame, error, busy, result, execute, previewRevision };
}
