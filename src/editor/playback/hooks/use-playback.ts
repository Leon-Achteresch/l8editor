import { errorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall } from "../../lib/engine";
import { preparePreview } from "../lib/preview-buffer";
import { createPreviewClock } from "../lib/preview-clock";
import { previewFrames, previewSettingsSchema } from "../lib/preview-plan";
import { playPreview } from "../lib/preview-player";
import type { PlaybackRun, PreviewBuffer } from "../types/preview";
import type { PlaybackOptions } from "../../shortcuts/types/shortcuts";

const PROGRESS_INTERVAL_MS = 100;

export function usePlayback({ snapshot, busy, execute, previewRevision }: PlaybackOptions) {
  const [phase, setPhase] = useState<"idle" | "preparing" | "playing" | "stopping">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [clock] = useState(createPreviewClock);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef<PlaybackRun | null>(null);
  const cache = useRef<{ key: string; buffer: PreviewBuffer } | null>(null);
  const latest = useRef({ snapshot, busy, execute });
  latest.current = { snapshot, busy, execute };

  const stop = useCallback(async () => {
    const run = current.current;
    if (!run || run.finishing) return;
    run.finishing = true;
    run.controller.abort();
    const frame = run.stopPlayer?.();
    if (cache.current?.buffer.pending) {
      cache.current.buffer.dispose();
      cache.current = null;
    }
    if (frame !== undefined && run.settings?.moveTimeToPreviewTime) {
      setPhase("stopping");
      // Synchronize the editor once, while the last displayed frame stays on screen.
      try { await latest.current.execute("time.set", { frame }); }
      catch (cause) { if (current.current === run) setError(errorMessage(cause, "Wiedergabe fehlgeschlagen.")); }
    }
    if (current.current !== run) return;
    current.current = null;
    clock.update(null);
    setPhase("idle");
  }, [clock]);

  const toggle = useCallback(async (shortcut = "spacebar") => {
    if (current.current || shortcut === "stop") { await stop(); return; }
    const comp = latest.current.snapshot?.comp;
    if (!comp || latest.current.busy) return;
    const run: PlaybackRun = { controller: new AbortController(), finishing: false };
    current.current = run;
    setPhase("preparing");
    setProgress(0);
    setError(null);
    try {
      const settings = previewSettingsSchema.parse(await engineCall("playback.settings.get", { shortcut }));
      run.controller.signal.throwIfAborted();
      run.settings = settings;
      const key = JSON.stringify([comp.id, comp.frameRate, comp.width, comp.height, settings.resolution,
        settings.customResolution, previewFrames(settings)]);
      const start = (buffer: PreviewBuffer) => {
        if (run.stopPlayer || run.controller.signal.aborted || current.current !== run) return;
        const canvas = canvasRef.current;
        if (!canvas) throw new Error("Die Videovorschau ist nicht verfügbar.");
        run.stopPlayer = playPreview({ settings, buffer, canvas, frameRate: comp.frameRate,
          clock, onEnd: () => { void stop(); },
          onError: (cause) => {
            cache.current?.buffer.dispose();
            cache.current = null;
            setError(errorMessage(cause, "Wiedergabe fehlgeschlagen.")); void stop();
          } });
        setPhase("playing");
      };
      if (cache.current?.key !== key) {
        cache.current?.buffer.dispose();
        cache.current = null;
        let lastProgressAt = -Infinity;
        const buffer = await preparePreview({ comp: comp.id, settings, width: comp.width, height: comp.height,
          frameRate: comp.frameRate, signal: run.controller.signal,
          onReady: (buffer) => {
            if (current.current !== run || run.controller.signal.aborted) return;
            cache.current = { key, buffer };
            start(buffer);
          },
          onProgress: (next) => {
            if (current.current !== run || run.controller.signal.aborted) return;
            const now = performance.now();
            if (next < 1 && now - lastProgressAt < PROGRESS_INTERVAL_MS) return;
            lastProgressAt = now;
            setProgress(next);
          } });
        if (run.controller.signal.aborted) { buffer.dispose(); run.controller.signal.throwIfAborted(); }
        cache.current = { key, buffer };
      } else {
        await cache.current.buffer.waitForFrame?.(settings.plan.first, run.controller.signal);
        run.controller.signal.throwIfAborted();
      }
      setProgress(1);
      start(cache.current.buffer);
    } catch (cause) {
      if (current.current !== run || run.controller.signal.aborted) return;
      run.stopPlayer?.();
      cache.current?.buffer.dispose();
      cache.current = null;
      current.current = null;
      clock.update(null);
      setError(errorMessage(cause, "Wiedergabe fehlgeschlagen."));
      setPhase("idle");
    }
  }, [clock, stop]);

  // Time changes preserve the cache; content edits and composition changes invalidate it.
  const source = previewRevision ?? snapshot;
  useEffect(() => {
    current.current?.controller.abort();
    current.current?.stopPlayer?.();
    current.current = null;
    cache.current?.buffer.dispose();
    cache.current = null;
    clock.update(null);
    setPhase("idle");
    setError(null);
  }, [snapshot?.comp?.id, source, clock]);

  useEffect(() => {
    return () => {
      current.current?.controller.abort();
      current.current?.stopPlayer?.();
      current.current = null;
      cache.current?.buffer.dispose();
      cache.current = null;
    };
  }, []);

  return { playing: phase !== "idle", playbackError: error, clock,
    surface: { canvasRef, active: phase === "playing" || phase === "stopping", preparing: phase === "preparing", progress },
    togglePlayback: (shortcut?: unknown) => { void toggle(typeof shortcut === "string" ? shortcut : "spacebar"); } };
}
