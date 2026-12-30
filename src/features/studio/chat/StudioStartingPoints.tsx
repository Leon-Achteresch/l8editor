import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { STARTING_POINTS } from "./lib/starting-points";
import { StudioStartingPoint } from "./StudioStartingPoint";
import type { StudioStartingPointsProps } from "./types/studio-starting-point";

const SHARE = 1.5;
const GONE = { flexGrow: 0, opacity: 0 };

export function StudioStartingPoints({ onPick }: StudioStartingPointsProps) {
  const { duration, reducedMotion } = useMotionFeedback();
  return <m.div className="studio-start" initial={reducedMotion ? false : GONE} animate={{ flexGrow: SHARE, opacity: 1 }} exit={GONE} transition={{ duration, ease: "easeOut" }}>
    <ul aria-label="Startpunkte">{STARTING_POINTS.map((point) => <li key={point.title}><StudioStartingPoint point={point} onPick={onPick} /></li>)}</ul>
  </m.div>;
}
