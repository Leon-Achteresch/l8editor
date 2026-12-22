import { errorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall } from "../../lib/engine";
import { createLiveValue } from "../lib/live-value";
import { createPreviewClock } from "../lib/preview-clock";
import { previewSettingsSchema } from "../lib/preview-plan";
import { startPreview } from "../lib/preview-run";
import { useFrameCache } from "./use-frame-cache";
import type { PlaybackPhase, PlaybackRun, PreviewProgress } from "../types/preview";
import type { PlaybackOptions } from "../../shortcuts/types/shortcuts";

const PLAYBACK_FAILED = "Wiedergabe fehlgeschlagen.";
const NOTHING_PREPARED: PreviewProgress = { share: 0, waitMs: null };

export function usePlayback({ snapshot, busy, execute, previewRevision }: PlaybackOptions) {
  const [phase, setPhase] = useState<PlaybackPhase>("idle");
  const [progress] = useState(() => createLiveValue(NOTHING_PREPARED));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [clock] = useState(createPreviewClock);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef<PlaybackRun | null>(null);
  const latest = useRef({ snapshot, busy, execute });
  latest.current = { snapshot, busy, execute };
  const comp = snapshot?.comp ?? null;
  const source = previewRevision ?? snapshot;
  const { cache, collect, resolve } = useFrameCache({ comp, source, canvasRef });

  const release = useCallback(() => {
    const run = current.current;
    current.current = null;
    run?.controller.abort();
    run?.preview?.stop();
    clock.update(null);
  }, [clock]);

  const stop = useCallback(async () => {
    const run = current.current;
    if (!run || run.finishing) return;
    run.finishing = true;
    run.preview?.stop();
    run.controller.abort();
    const frame = run.preview?.frame();
    if (frame !== undefined && run.preview?.started() && run.settings?.moveTimeToPreviewTime) {
      setPhase("stopping");
      try { await latest.current.execute("time.set", { frame }); }
      catch (cause) { if (current.current === run) setError(errorMessage(cause, PLAYBACK_FAILED)); }
    }
    if (current.current !== run) return;
    release();
    setPhase("idle");
  }, [release]);

  const toggle = useCallback(async (shortcut = "spacebar") => {
    if (current.current || shortcut === "stop") { await stop(); return; }
    const target = latest.current.snapshot?.comp;
    if (!target || latest.current.busy) return;
    const run: PlaybackRun = { controller: new AbortController(), finishing: false };
    const { signal } = run.controller;
    const owns = () => current.current === run && !signal.aborted;
    const fail = (cause: unknown) => {
      if (!owns()) return;
      release();
      setError(errorMessage(cause, PLAYBACK_FAILED));
      setPhase("idle");
    };
    current.current = run;
    setPhase("preparing");
    progress.set(NOTHING_PREPARED);
    setError(null);
    setNotice(null);
    try {
      const settings = resolve(previewSettingsSchema.parse(await engineCall("playback.settings.get", { shortcut })));
      signal.throwIfAborted();
      run.settings = settings;
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("Die Videovorschau ist nicht verfügbar.");
      const preview = await startPreview({ target: { comp: target.id, ...target }, settings, canvas, clock, signal,
        onPhase: (next) => { if (owns() && !run.finishing) setPhase(next); },
        onProgress: (next) => { if (owns()) progress.set(next); },
        onCached: collect,
        onTruncated: (seconds) => { if (owns()) setNotice(`Vorschauspeicher voll: ${seconds.toLocaleString("de-DE", { maximumFractionDigits: 1 })} s werden abgespielt.`); },
        onEnd: () => { void stop(); }, onError: fail });
      if (!owns()) { preview.stop(); return; }
      run.preview = preview;
    } catch (cause) { fail(cause); }
  }, [clock, collect, progress, release, resolve, stop]);

  useEffect(() => {
    release();
    setPhase("idle");
    setError(null);
    setNotice(null);
  }, [comp?.id, source, release]);
  useEffect(() => release, [release]);

  return { playing: phase !== "idle", playbackError: error, clock, cache,
    surface: { canvasRef, active: phase === "playing" || phase === "buffering" || phase === "stopping",
      preparing: phase === "preparing" || phase === "buffering", progress, notice },
    togglePlayback: (shortcut?: unknown) => { void toggle(typeof shortcut === "string" ? shortcut : "spacebar"); } };
}
