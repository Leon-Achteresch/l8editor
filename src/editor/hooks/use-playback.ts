import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { engineCall } from "../lib/engine";
import type { PlaybackOptions } from "../types/shortcuts";

const previewSchema = z.object({ loop: z.boolean(), moveTimeToPreviewTime: z.boolean().optional(), plan: z.object({ start: z.number(), end: z.number(), first: z.number(), step: z.number().positive(), fps: z.number().positive() }) });

export function usePlayback({ snapshot, busy, execute }: PlaybackOptions) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const generation = useRef(0);
  const latest = useRef({ snapshot, busy, execute });
  latest.current = { snapshot, busy, execute };
  const stop = useCallback(() => { running.current = false; generation.current += 1; setPlaying(false); }, []);
  const toggle = async (shortcut = "spacebar") => {
    if (running.current || shortcut === "stop") { stop(); return; }
    const comp = latest.current.snapshot?.comp;
    if (!comp || latest.current.busy) return;
    running.current = true;
    const token = ++generation.current;
    setPlaying(true);
    setError(null);
    try {
      const { plan, loop } = previewSchema.parse(await engineCall("playback.settings.get", { shortcut }));
      const started = performance.now();
      let previous = -1;
      while (running.current && token === generation.current) {
        const steps = Math.floor((performance.now() - started) / 1000 * plan.fps / plan.step);
        let frame = plan.first + steps * plan.step;
        if (frame > plan.end) {
          if (!loop) break;
          frame = plan.start + ((frame - plan.end - 1) % (plan.end - plan.start + 1));
        }
        if (frame !== previous) {
          if (!await latest.current.execute("time.set", { frame })) break;
          previous = frame;
        }
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (token === generation.current) { running.current = false; setPlaying(false); }
    }
  };
  useEffect(() => {
    const stopWhenHidden = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", stopWhenHidden);
    window.addEventListener("blur", stop);
    return () => { running.current = false; generation.current += 1; document.removeEventListener("visibilitychange", stopWhenHidden); window.removeEventListener("blur", stop); };
  }, [stop]);
  useEffect(() => { stop(); }, [snapshot?.comp?.id, stop]);
  return { playing, playbackError: error, togglePlayback: (shortcut?: string) => { void toggle(shortcut); } };
}
