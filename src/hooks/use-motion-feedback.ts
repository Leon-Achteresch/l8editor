import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { MotionProps } from "motion/react";

export function useMotionFeedback() {
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.18;
  const reveal = {
    initial: reducedMotion ? false : { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration, ease: "easeOut" },
  } satisfies MotionProps;
  return {
    reveal,
    duration,
    reducedMotion,
    feedbackDuration: reducedMotion ? 0 : 0.12,
    press: reducedMotion ? undefined : { opacity: 0.8 },
  };
}
