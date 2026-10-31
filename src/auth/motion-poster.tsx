import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useState } from "react";

const FRAME_COUNT = 120;
const RIBBON_STRANDS = 18;

export function MotionPoster() {
  const { reveal } = useMotionFeedback();
  const [frame, setFrame] = useState(48);
  const progress = frame / FRAME_COUNT;

  return (
    <div className="motion-poster">
      <div className="motion-poster-meta" aria-hidden="true"><span>Study 008 — Continuity</span><span>{String(frame).padStart(3, "0")} / 120</span></div>
      <m.svg {...reveal} className="motion-poster-art" viewBox="0 0 640 330" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="auth-ribbon" x1="100" y1="40" x2="500" y2="300" gradientUnits="userSpaceOnUse"><stop stopColor="#e8e2ff" /><stop offset=".48" stopColor="#a99cff" /><stop offset="1" stopColor="#6651c4" /></linearGradient>
        </defs>
        <path className="motion-orbit" d="M30 165H610M320 15V315" />
        <ellipse className="motion-orbit" cx="320" cy="165" rx="265" ry="128" />
        <g transform={`translate(320 165) rotate(${progress * 70 - 28}) scale(${0.88 + progress * 0.16})`}>
          {Array.from({ length: RIBBON_STRANDS }, (_, index) => (
            <path key={index} d="M-220 0C-220-150-75-150 0 0S220 150 220 0S75-150 0 0S-220 150-220 0Z" transform={`rotate(${index * 2.5 - 21})`} stroke="url(#auth-ribbon)" strokeWidth="3" opacity={0.6 + index / 50} />
          ))}
        </g>
        <g className="motion-frame"><path d="M50 75V45H80M560 45H590V75M590 255V285H560M80 285H50V255" /><circle cx="320" cy="165" r="3" /></g>
      </m.svg>
      <div className="motion-transport">
        <label htmlFor="auth-frame">Explore the motion <span aria-hidden="true">↔</span></label>
        <input id="auth-frame" type="range" min="0" max={FRAME_COUNT} value={frame} onChange={(event) => setFrame(event.currentTarget.valueAsNumber)} aria-valuetext={`Frame ${frame} of ${FRAME_COUNT}`} />
        <output htmlFor="auth-frame">{String(frame).padStart(3, "0")}</output>
      </div>
    </div>
  );
}
