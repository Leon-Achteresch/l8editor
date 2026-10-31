import { useCallback, useEffect, useRef, useState } from "react";
import { commandsSchema, engineCall, frameSchema, snapshotSchema } from "../lib/engine";
import type { EngineCommand, Snapshot } from "../types/editor";

export function useEditor() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [commands, setCommands] = useState<EngineCommand[]>([]);
  const [frame, setFrame] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<unknown>(null);
  const locked = useRef(false);
  const refresh = useCallback(async () => {
    const next = snapshotSchema.parse(await engineCall("l8.snapshot"));
    setFrame(null);
    setSnapshot(next);
    setCommands(commandsSchema.parse(await engineCall("command.list")));
    if (!next.comp) return;
    const image = frameSchema.parse(await engineCall("l8.frame", { time: next.project.time }));
    setFrame(image.src);
  }, []);
  const execute = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    if (locked.current) return false;
    locked.current = true;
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
  return { snapshot, commands, frame, error, busy, result, execute };
}
