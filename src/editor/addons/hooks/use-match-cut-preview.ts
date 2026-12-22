import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { MatchCutPlan } from "../types/text-match-cut";

export function useMatchCutPreview(plan: MatchCutPlan | null, playing: boolean) {
  const reducedMotion = useReducedMotion();
  const [time, setTime] = useState(0);
  const elapsed = useRef(0);
  useEffect(() => {
    if (!plan || !playing || reducedMotion) return;
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now - elapsed.current * 1000;
      elapsed.current = ((now - start) / 1000) % plan.settings.duration;
      setTime(elapsed.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [plan, playing, reducedMotion]);
  const activeTime = reducedMotion ? 0 : time;
  const scene = plan?.scenes.find((item) => activeTime >= item.start && activeTime < item.end) ?? plan?.scenes[0];
  return { scene, reducedMotion, running: playing && !reducedMotion };
}
