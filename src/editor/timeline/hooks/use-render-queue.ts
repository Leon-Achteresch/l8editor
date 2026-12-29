import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { QueueDestination } from "../types/queue-destination";
import { loadRenderQueue } from "../lib/render-queue";
import { confirmReplacement } from "../../export/lib/confirm-replacement";
import type { RenderQueuePanelProps } from "../types/workspace";

const RENDER = "renderQueue.render";

export function useRenderQueue({ comp, busy, execute, revision = 0, active = true }: RenderQueuePanelProps) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queue = useQuery({ queryKey: ["engine", "render-queue", revision], queryFn: loadRenderQueue,
    enabled: Boolean(comp) && active, retry: false, refetchInterval: (query) => query.state.data?.rendering ? 400 : false });
  const run = async (command: string, params: Record<string, unknown>, startAfter = false) => {
    if (busy || locked.current || !comp) return false;
    locked.current = true; setPending(true); setError(null);
    try {
      if (command === RENDER && !await confirmReplacement({})) return false;
      const success = await execute(command, params);
      if (!success) { setError("Renderaktion fehlgeschlagen. Erneut versuchen."); return false; }
      if (!startAfter) return true;
      if (!await confirmReplacement({})) return false;
      if (!await execute(RENDER, { wait: false })) {
        setError("Export konnte nicht starten. Erneut rendern.");
        return false;
      }
      return true;
    } catch {
      setError("Renderaktion fehlgeschlagen. Erneut versuchen.");
      return false;
    } finally {
      try { await queue.refetch(); } finally { locked.current = false; setPending(false); }
    }
  };
  const moveOutputs = async (outputs: readonly QueueDestination[]) => {
    if (busy || locked.current || !comp || queue.data?.rendering || !outputs.length) return false;
    locked.current = true; setPending(true); setError(null);
    let changed = 0;
    try {
      for (const output of outputs) {
        if (!await execute("renderQueue.setOutput", { item: output.item, path: output.path })) throw new Error("Ausgabeziel nicht übernommen.");
        changed++;
      }
      return true;
    } catch {
      setError(`${changed} von ${outputs.length} Ausgabezielen übernommen. Restliche Ziele wurden nicht geändert. Prüfe die Liste vor erneutem Anwenden.`);
      return false;
    } finally {
      try { await queue.refetch(); } finally { locked.current = false; setPending(false); }
    }
  };
  return { queue, pending, error, run, moveOutputs };
}
