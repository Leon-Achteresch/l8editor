import { errorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useRef, useState } from "react";
import { createLiveValue } from "../../playback/lib/live-value";
import { renderLivePreview } from "../lib/live-preview-frame";
import type { EditorPixels } from "../../types/frame";
import type { CanvasPreviewRequest } from "../types/preview";

export function useCanvasPreview() {
  const [frame] = useState(() => createLiveValue<EditorPixels | null>(null));
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<CanvasPreviewRequest | null>(null);
  const running = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current++; pending.current = null; };
  }, []);

  const clear = useCallback(() => {
    generation.current++;
    pending.current = null;
    frame.set(null);
    setError(null);
  }, [frame]);

  const stop = () => { generation.current++; pending.current = null; };

  const request = (next: CanvasPreviewRequest) => {
    pending.current = next;
    if (running.current) return;
    const drain = async () => {
      running.current = true;
      try {
        while (pending.current && mounted.current) {
          const current = pending.current;
          const version = generation.current;
          pending.current = null;
          try {
            const image = await renderLivePreview(current);
            if (mounted.current && version === generation.current) { frame.set(image); setError(null); }
          } catch (cause) {
            if (mounted.current && version === generation.current) {
              setError(errorMessage(cause, "Vorschau konnte nicht geladen werden."));
              pending.current = null;
            }
          }
        }
      } finally { running.current = false; }
    };
    void drain();
  };
  return { frame, error, request, clear, stop };
}
