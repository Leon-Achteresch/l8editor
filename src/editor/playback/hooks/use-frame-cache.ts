import { useCallback, useEffect, useRef, useState } from "react";
import { engineCall } from "../../lib/engine";
import { resolveAutoResolution } from "../lib/auto-resolution";
import { createLiveValue } from "../lib/live-value";
import { previewSettingsSchema } from "../lib/preview-plan";
import { cachedPreviewRanges } from "../lib/preview-session";
import type { FrameRange } from "../types/frame-cache";
import type { PreviewSettings } from "../types/preview";
import type { FrameCacheOptions } from "../types/use-frame-cache";

const EDIT_QUIET_MS = 300;

export function useFrameCache({ comp, source, canvasRef }: FrameCacheOptions) {
  const [cache] = useState(() => createLiveValue<readonly FrameRange[]>([]));
  const used = useRef(false);
  const latest = useRef(comp);
  latest.current = comp;

  const resolve = useCallback((settings: PreviewSettings) => {
    const shown = (canvasRef.current?.parentElement?.clientWidth ?? 0) * window.devicePixelRatio;
    return latest.current ? resolveAutoResolution(settings, latest.current, shown) : settings;
  }, [canvasRef]);
  const collect = useCallback((ranges: readonly FrameRange[]) => {
    used.current = true;
    cache.set(ranges);
  }, [cache]);

  useEffect(() => {
    if (cache.get().length > 0) cache.set([]);
    if (!used.current) return;
    let current = true;
    const timer = setTimeout(async () => {
      const target = latest.current;
      if (!target) return;
      try {
        const settings = resolve(previewSettingsSchema.parse(await engineCall("playback.settings.get", { shortcut: "spacebar" })));
        const end = Math.max(0, Math.round(target.duration * target.frameRate) - 1);
        const ranges = await cachedPreviewRanges({ comp: target.id, ...target }, { ...settings, loop: false, plan: { ...settings.plan, start: 0, first: 0, end, step: 1 } });
        if (current) cache.set(ranges);
      } catch (cause) { console.error("Vorschaucache konnte nicht gelesen werden.", cause); }
    }, EDIT_QUIET_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [comp?.id, source, cache, resolve]);

  return { cache, collect, resolve };
}
