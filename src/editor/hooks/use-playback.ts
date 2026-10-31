import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall } from "../lib/engine";
import { preparePreview } from "../playback/lib/preview-buffer";
import { createPreviewClock } from "../playback/lib/preview-clock";
import { previewFrames, previewSettingsSchema } from "../playback/lib/preview-plan";
import { playPreview } from "../playback/lib/preview-player";
import type { PlaybackRun, PreviewBuffer } from "../playback/types/preview";
import type { PlaybackOptions } from "../types/shortcuts";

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
    if (frame !== undefined && run.settings?.moveTimeToPreviewTime) {
      setPhase("stopping");
      // Synchronize the editor once, while the last displayed frame stays on screen.
      try { await latest.current.execute("time.set", { frame }); }
      catch (cause) { if (current.current === run) setError(cause instanceof Error ? cause.message : String(cause)); }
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
      if (cache.current?.key !== key) {
        cache.current?.buffer.dispose();
        cache.current = null;
        const buffer = await preparePreview({ settings, width: comp.width, height: comp.height,
          frameRate: comp.frameRate, signal: run.controller.signal,
          onProgress: (next) => { if (current.current === run && !run.controller.signal.aborted) setProgress(next); } });
        if (run.controller.signal.aborted) { buffer.dispose(); run.controller.signal.throwIfAborted(); }
        cache.current = { key, buffer };
      }
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("Die Videovorschau ist nicht verfügbar.");
      run.stopPlayer = playPreview({ settings, buffer: cache.current.buffer, canvas, frameRate: comp.frameRate,
        clock, onEnd: () => { void stop(); },
        onError: (cause) => { setError(cause instanceof Error ? cause.message : String(cause)); void stop(); } });
      setPhase("playing");
    } catch (cause) {
      if (current.current !== run || run.controller.signal.aborted) return;
      current.current = null;
      clock.update(null);
      setError(cause instanceof Error ? cause.message : String(cause));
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
  }, [snapshot?.comp?.id, source, clock]);

  useEffect(() => {
    const stopWhenHidden = () => { if (document.hidden) void stop(); };
    const stopOnBlur = () => { void stop(); };
    document.addEventListener("visibilitychange", stopWhenHidden);
    window.addEventListener("blur", stopOnBlur);
    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      window.removeEventListener("blur", stopOnBlur);
      current.current?.controller.abort();
      current.current?.stopPlayer?.();
      current.current = null;
      cache.current?.buffer.dispose();
      cache.current = null;
    };
  }, [stop]);

  return { playing: phase !== "idle", playbackError: error, clock,
    surface: { canvasRef, active: phase === "playing" || phase === "stopping", preparing: phase === "preparing", progress },
    togglePlayback: (shortcut?: string) => { void toggle(shortcut); } };
}
