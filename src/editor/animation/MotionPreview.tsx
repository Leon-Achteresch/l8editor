import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MOTION_START_SCALE } from "./lib/motion-preset-definitions";
import type { MotionPreviewProps } from "./types/motion-preset";

export function MotionPreview({ preset, options, playing }: MotionPreviewProps) {
  const { reducedMotion } = useMotionFeedback();
  const hidden = { opacity: 0, x: preset === "slide" ? -18 : 0, y: preset === "rise" ? 18 : 0, scale: preset === "pop" ? MOTION_START_SCALE : 1 };
  const visible = { opacity: 1, x: 0, y: 0, scale: 1 };
  const frames = options.direction === "in" ? [hidden, visible] : [visible, hidden];
  const animated = playing && !reducedMotion;
  return <span className="motion-sample" aria-hidden="true">
    <span className="motion-sample-guide" />
    <m.span className="motion-sample-subject" initial={false}
      animate={animated ? { opacity: frames.map((frame) => frame.opacity), x: frames.map((frame) => frame.x), y: frames.map((frame) => frame.y), scale: frames.map((frame) => frame.scale) } : visible}
      transition={animated ? { duration: options.duration, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.8 } : { duration: 0 }}>
      <span>Aa</span><i />
    </m.span>
  </span>;
}
