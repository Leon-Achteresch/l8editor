import { useCallback, useRef, useState } from "react";
import type { LottieExportReport, LottieExportResult } from "../types/lottie-export-result";

export function useLottieExportReport() {
  const [lottieExportReport, setReport] = useState<LottieExportReport | null>(null);
  const latestAction = useRef(0);
  // Bind identity to the queued request without sending private metadata to the engine.
  const requests = useRef(new WeakMap<Record<string, unknown>, number>());
  const prepareLottieExport = useCallback((params: Record<string, unknown>) => {
    const request = { ...params };
    requests.current.set(request, ++latestAction.current);
    setReport(null);
    return request;
  }, []);
  const clearLottieExport = useCallback(() => {
    latestAction.current += 1;
    setReport(null);
  }, []);
  const acceptLottieExport = useCallback((params: Record<string, unknown>, result: LottieExportResult) => {
    const actionId = requests.current.get(params);
    if (actionId === undefined || actionId !== latestAction.current) return;
    setReport({ actionId, result });
  }, []);
  return { lottieExportReport, prepareLottieExport, clearLottieExport, acceptLottieExport };
}
