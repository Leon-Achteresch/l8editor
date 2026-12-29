import { m } from "motion/react";
import { EASE_SMOOTH_OUT } from "@/lib/ease";
import type { GuideMarkerProps } from "./types/guide-view";

const OUTSET = 4;

export function GuideRing({ hop, rect }: GuideMarkerProps) {
  const box = { x: rect.x - OUTSET, y: rect.y - OUTSET, width: rect.width + 2 * OUTSET, height: rect.height + 2 * OUTSET };
  return <m.div className="guide-ring" data-reason={hop.reason} data-anchor={hop.anchor} aria-hidden="true"
    initial={{ ...box, opacity: 0 }} animate={{ ...box, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: EASE_SMOOTH_OUT }}>
    <span className="guide-ring-pulse" />
  </m.div>;
}
