import { errorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall } from "../../lib/engine";
import { parseWarpStatus } from "../lib/warp-analysis";
import type { WarpAnalysisProps, WarpStatus } from "../types/warp-analysis";

const POLL_MS = 250;
const STATUS_ERROR = "Status der Stabilisierung nicht lesbar.";
const START_ERROR = "Analyse konnte nicht gestartet werden.";
const FAILED = "Analyse fehlgeschlagen";

export function useWarpAnalysis({ effect, context }: WarpAnalysisProps) {
  const [status, setStatus] = useState<WarpStatus | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const { comp, layer, execute } = context;
  const uid = effect.uid;
  const running = status?.running === true;

  const read = useCallback(async () => {
    const next = parseWarpStatus(await engineCall("warp.status", { comp, layer, effect: uid }));
    if (mounted.current) setStatus(next);
    return next;
  }, [comp, layer, uid]);

  useEffect(() => {
    mounted.current = true;
    read().catch((cause: unknown) => setError(errorMessage(cause, STATUS_ERROR)));
    return () => { mounted.current = false; };
  }, [read, context.revision]);

  const finish = useCallback((next: WarpStatus) => {
    if (next.outcome?.error) setError(`${FAILED}: ${next.outcome.error}`);
    void execute("project.summary");
  }, [execute]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      read().then((next) => {
        if (next.running || !mounted.current) return;
        setCancelling(false);
        finish(next);
      }).catch((cause: unknown) => setError(errorMessage(cause, STATUS_ERROR)));
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [running, read, finish]);

  const start = async () => {
    setError(null);
    if (!await execute("warp.analyze", { comp, layer, effect: uid })) {
      setError(START_ERROR);
      return;
    }
    try {
      const next = await read();
      if (!next.running) finish(next);
    } catch (cause) {
      setError(errorMessage(cause, STATUS_ERROR));
    }
  };

  const cancel = async () => {
    setCancelling(true);
    try { await engineCall("warp.cancel"); }
    catch (cause) { setCancelling(false); setError(errorMessage(cause, "Analyse konnte nicht abgebrochen werden.")); }
  };

  return { status, running, cancelling, error, start, cancel };
}
