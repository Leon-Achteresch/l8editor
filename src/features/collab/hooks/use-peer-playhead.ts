import { useEffect, useRef } from "react";
import { timelinePercent } from "@/editor/timeline/lib/timeline-scale";
import { peerPresences } from "../lib/peer-presence";

export function usePeerPlayhead(id: number, comp: number, duration: number) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const element = line.current;
      const seen = peerPresences.get().get(id);
      if (!element) return;
      const here = seen?.comp === comp;
      element.hidden = !here;
      if (here && seen) element.style.left = `${timelinePercent(Math.max(0, Math.min(duration, seen.time)), duration)}%`;
    };
    update();
    return peerPresences.subscribe(update);
  }, [id, comp, duration]);
  return line;
}
