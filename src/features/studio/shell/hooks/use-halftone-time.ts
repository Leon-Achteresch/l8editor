import { useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

const SECOND = 1_000;

export function useHalftoneTime(playing: boolean) {
  const still = useReducedMotion();
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!playing || still) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const passed = (now - last) / SECOND;
      last = now;
      setTime((current) => current + passed);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, still]);
  return time;
}
