import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MousePointer2 } from "lucide-react";
import { m } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { EASE_IN_OUT, EASE_SMOOTH_OUT } from "@/lib/ease";
import type { GuideMarkerProps } from "./types/guide-view";

const ARROWS = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight };

function middle({ x, y, width, height }: GuideMarkerProps["rect"]) {
  return { x: x + width / 2, y: y + height / 2 };
}

export function GuidePointer({ hop, rect }: GuideMarkerProps) {
  const reduced = useReducedMotion();
  const end = middle(hop.drag?.to ?? rect);
  const Icon = hop.reason === "scroll" ? ARROWS[hop.direction ?? "down"] : MousePointer2;
  const start = hop.drag && !reduced ? middle(hop.drag.from) : null;
  const travels = start !== null && Math.abs(start.x - end.x) > 8;
  return <m.div className="guide-pointer" data-gesture={travels ? "drag" : hop.reason === "scroll" ? "scroll" : "tap"} aria-hidden="true"
    initial={{ ...end, opacity: 0 }} exit={{ opacity: 0 }}
    animate={travels && start ? { x: [start.x, end.x], y: [start.y, end.y], opacity: 1 } : { ...end, opacity: 1 }}
    transition={travels ? { duration: 1.3, ease: EASE_IN_OUT, repeat: Infinity, repeatDelay: 0.9, opacity: { duration: 0.2 } } : { duration: 0.42, ease: EASE_SMOOTH_OUT }}>
    <Icon size={20} />
  </m.div>;
}
