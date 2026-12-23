import { useEffect, useEffectEvent, useRef, useState } from "react";
import { findAnchor, openLists } from "../lib/guide-dom";
import { routeTo } from "../lib/guide-route";
import { useGuideStore } from "../lib/guide-store";
import { isElsewhere } from "../lib/guide-run";
import { guideLayer, isLayerGone } from "../lib/guide-values";
import type { GuideHop } from "../types/guide-route";
import type { GuideRun, GuideWorld } from "../types/guide-run";

const POLL_MS = 150;
const PATIENCE_MS = 1_500;

function signature(hop: GuideHop | null) {
  if (!hop) return "";
  const { element: _element, container: _container, ...shown } = hop;
  return JSON.stringify(shown, (_key, value: unknown) => typeof value === "number" ? Math.round(value) : value);
}

function currentHop(run: GuideRun, world: GuideWorld): GuideHop | null {
  if (run.status !== "running" || isElsewhere(run, world)) return null;
  if (isLayerGone(run, world)) return { anchor: "timeline.layer", reason: "missing", element: null, rect: null };
  const hop = routeTo(run.guide.steps[run.index], {
    layer: run.layer, selected: world.selected, playing: world.playing, open: world.comp !== null,
    locked: Boolean(guideLayer(world, run)?.switches?.locked), duration: world.comp?.duration ?? 0, time: world.time,
  });
  return { ...hop, lists: [...hop.lists ?? [], ...openLists()] };
}

export function useGuideHop(run: GuideRun, world: GuideWorld) {
  const [hop, setHop] = useState<GuideHop | null>(() => currentHop(run, world));
  const waiting = useRef<number | null>(null);
  const look = useEffectEvent(() => {
    const step = run.status === "running" ? run.guide.steps[run.index].done : null;
    if (step?.kind === "open" && findAnchor(step.anchor, run.layer)) useGuideStore.getState().observe({ ...world, opened: step.anchor });
    const next = currentHop(run, world);
    if (next?.reason !== "wait") waiting.current = null;
    else if (hop) {
      waiting.current ??= performance.now();
      if (performance.now() - waiting.current < PATIENCE_MS) return;
    }
    if (signature(next) !== signature(hop)) setHop(next);
  });
  useEffect(() => { look(); }, [run, world]);
  useEffect(() => {
    let frame = 0;
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => look()); };
    const timer = window.setInterval(() => look(), POLL_MS);
    window.addEventListener("scroll", soon, true);
    window.addEventListener("resize", soon);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon, true);
      window.removeEventListener("resize", soon);
    };
  }, []);
  return hop;
}
