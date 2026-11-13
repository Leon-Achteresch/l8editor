import { errorMessage } from "@/lib/error-message";
import { snapTimelineTime } from "../../timeline/lib/timeline-scale";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPreviewClock } from "../lib/preview-clock";
import { renderScrubFrame } from "../lib/scrub-frame";
import type { EditorPixels } from "../../types/frame";
import type { ScrubPreviewOptions } from "../../timeline/types/timeline-scrub";

// At most eight 960 × 960 RGBA images (28.2 MiB), independent of composition length.
const CACHED_FRAMES = 8;

export function useScrubPreview({ comp, revision, execute }: ScrubPreviewOptions) {
  const [active, setActive] = useState(false);
  const [visible, setVisible] = useState(false);
  const [clock] = useState(createPreviewClock);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const presented = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<number | null>(null);
  const running = useRef(false);
  const scheduled = useRef<number | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);
  const cache = useRef(new Map<number, EditorPixels>());
  const latest = useRef({ comp, execute });
  latest.current = { comp, execute };

  const cancel = useCallback(() => {
    generation.current++;
    pending.current = null;
    if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    scheduled.current = null;
    setActive(false);
    setVisible(false);
    presented.current = false;
    clock.update(null);
    setError(null);
  }, [clock]);

  const schedule = useCallback(function scheduleFrame() {
    if (running.current || scheduled.current !== null || pending.current === null || !mounted.current) return;
    scheduled.current = requestAnimationFrame(async () => {
      scheduled.current = null;
      const target = pending.current;
      const composition = latest.current.comp;
      if (target === null || !composition) return;
      pending.current = null;
      const version = generation.current;
      running.current = true;
      try {
        const image = cache.current.get(target) ?? await renderScrubFrame(composition.id, target);
        if (!mounted.current || version !== generation.current) return;
        cache.current.delete(target);
        cache.current.set(target, image);
        if (cache.current.size > CACHED_FRAMES) cache.current.delete(cache.current.keys().next().value ?? target);
        // Present completed work even during rapid input; discarding every older
        // request would freeze the preview whenever rendering exceeds one frame.
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d", { alpha: false });
        if (!canvas || !context) throw new Error("Die Editorvorschau ist nicht verfügbar.");
        if (canvas.width !== image.width) canvas.width = image.width;
        if (canvas.height !== image.height) canvas.height = image.height;
        context.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
        clock.update(target);
        if (!presented.current) { presented.current = true; setVisible(true); }
        setError(null);
      } catch (cause) {
        if (mounted.current && version === generation.current) setError(errorMessage(cause, "Vorschau konnte nicht geladen werden."));
      } finally {
        running.current = false;
        scheduleFrame();
      }
    });
  }, [clock]);

  const seek = useCallback((value: number) => {
    const composition = latest.current.comp;
    if (!composition || !Number.isFinite(value)) return;
    const target = snapTimelineTime(value, composition.duration, composition.frameRate);
    setActive(true);
    pending.current = target;
    schedule();
  }, [schedule]);

  const commit = useCallback(async (value: number) => {
    // Keep the current pixels visible until the full editor update replaces them.
    generation.current++;
    pending.current = null;
    if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    scheduled.current = null;
    const version = generation.current;
    try { return await latest.current.execute("time.set", { time: value }); }
    finally { if (mounted.current && version === generation.current) cancel(); }
  }, [cancel]);

  useEffect(() => { cancel(); cache.current.clear(); }, [comp?.id, revision, cancel]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
      pending.current = null;
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    };
  }, []);

  return { error, active, clock, seek, commit, cancel,
    surface: { canvasRef, active: visible, preparing: false, progress: 0 } };
}
