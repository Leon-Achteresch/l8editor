import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadRenderQueue } from "../lib/render-queue";
import type { RenderQueuePanelProps } from "../types/workspace";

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
      const success = await execute(command, params);
      if (!success) { setError("Renderaktion fehlgeschlagen. Erneut versuchen."); return false; }
      if (startAfter && !await execute("renderQueue.render", { wait: false })) {
        setError("Export konnte nicht starten. Erneut rendern.");
        return false;
      }
      return true;
    } catch {
      setError("Renderaktion fehlgeschlagen. Erneut versuchen.");
      return false;
    } finally {
      await queue.refetch();
      locked.current = false; setPending(false);
    }
  };
  return { queue, pending, error, run };
}
