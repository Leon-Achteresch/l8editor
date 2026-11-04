import { m, useTransform } from "motion/react";
import type { WelcomeAnimationProps } from "./types/welcome-animation";

export function WelcomeLoopTimeline({ progress }: WelcomeAnimationProps) {
  const playheadX = useTransform(progress, [0, 0.46, 0.54, 0.72, 0.92, 1], [152, 618, 618, 325, 152, 152]);
  return <svg viewBox="0 0 960 66" fill="none" className="welcome-loop-timeline" aria-hidden="true">
    <text x="28" y="44" className="welcome-timeline-label">Position</text>
    {[0, 2, 4, 6, 8, 10, 12].map((second) => <g key={second}>
      <text x={152 + second * 63} y="16" className="welcome-timeline-time">{String(second).padStart(2, "0")}s</text>
      <path d={`M${152 + second * 63} 22v34`} stroke="var(--l8-line)" />
    </g>)}
    <rect x="152" y="30" width="756" height="23" rx="5" fill="var(--l8-label-violet)" fillOpacity=".1" />
    <path d="M169 42h715" stroke="var(--l8-label-violet)" strokeOpacity=".22" />
    {[174, 325, 478, 618, 768, 885].map((x) => <rect key={x} x={x} y="38" width="7" height="7" rx="1" transform={`rotate(45 ${x + 3.5} 41.5)`} fill="var(--l8-label-violet)" fillOpacity=".65" />)}
    <m.g style={{ x: playheadX }}>
      <path d="M0 22v37" stroke="var(--l8-ink)" />
      <path d="m-4 21 4 5 4-5v-6h-8z" fill="var(--l8-ink)" />
    </m.g>
  </svg>;
}
