import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { MotionSelectProps } from "./types/motion-select";

export function MotionSelect({ disabled, ...props }: MotionSelectProps) {
  const { hover, duration } = useMotionFeedback();
  return <m.select whileFocus={disabled ? undefined : hover} transition={{ duration }} {...props} disabled={disabled} />;
}
