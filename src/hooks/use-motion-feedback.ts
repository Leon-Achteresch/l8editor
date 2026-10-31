import { useReducedMotion } from "motion/react";
import type { MotionProps } from "motion/react";

export function useMotionFeedback() {
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.16;
  const reveal = {
    initial: reducedMotion ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: reducedMotion ? 0 : -4 },
    transition: { duration, ease: "easeOut" },
  } satisfies MotionProps;
  return {
    reveal,
    duration,
    reducedMotion,
    hover: reducedMotion ? undefined : { filter: "brightness(1.08)" },
    press: reducedMotion ? undefined : { filter: "brightness(0.92)" },
  };
}
