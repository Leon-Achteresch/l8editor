import { errorMessage } from "@/lib/error-message";
import { useEffect, useRef, useState } from "react";
import { engineCall } from "../../lib/engine";
import { vectorTracePreviewSchema } from "../lib/vector-trace-preview";
import type { VectorTracePreview } from "../types/vector-trace-preview";
import type { VectorizeStateProps } from "../types/vectorize";

const PREVIEW_DELAY_MS = 140;
const PREVIEW_ERROR = "Vorschau konnte nicht erstellt werden.";
const APPLY_ERROR = "Formebene konnte nicht erstellt werden.";

export function useVectorize({ comp, layer, busy, execute, open, onClose }: VectorizeStateProps) {
  const [threshold, setThreshold] = useState(50);
  const [tolerance, setTolerance] = useState(1);
  const [invert, setInvert] = useState(false);
  const [preview, setPreview] = useState<VectorTracePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) return;
    const currentRequest = ++requestId.current;
    setPreviewing(true);
    setPreview(null);
    setError(null);
    const timeout = window.setTimeout(() => {
      void engineCall("layer.autoTrace", {
        comp: comp.id, layer: layer.id, channel: "luminance", threshold, tolerance, invert, preview: true,
      }).then((result) => {
        if (requestId.current !== currentRequest) return;
        setPreview(vectorTracePreviewSchema.parse(result));
      }).catch((cause: unknown) => {
        if (requestId.current !== currentRequest) return;
        const message = errorMessage(cause, PREVIEW_ERROR);
        const noContours = message.toLowerCase().includes("nothing to trace");
        setError(noContours ? null : message);
        setPreview(noContours ? { paths: [], width: comp.width, height: comp.height, count: 0 } : null);
      }).finally(() => {
        if (requestId.current === currentRequest) setPreviewing(false);
      });
    }, PREVIEW_DELAY_MS);
    return () => {
      window.clearTimeout(timeout);
      requestId.current += 1;
    };
  }, [open, comp.id, comp.width, comp.height, layer.id, threshold, tolerance, invert]);

  const apply = async () => {
    if (busy || applying || previewing || !preview?.count) return;
    setApplying(true);
    setError(null);
    try {
      const success = await execute("layer.autoTrace", {
        comp: comp.id, layer: layer.id, channel: "luminance", threshold, tolerance, invert, output: "shape",
      });
      if (success) onClose();
      else setError(APPLY_ERROR);
    } catch (cause) {
      setError(errorMessage(cause, APPLY_ERROR));
    } finally {
      setApplying(false);
    }
  };

  return { threshold, setThreshold, tolerance, setTolerance, invert, setInvert, preview, previewing, applying, error, apply };
}
