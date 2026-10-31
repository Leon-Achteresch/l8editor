import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { MotionTextareaProps } from "./types/motion-textarea";

export function MotionTextarea({ disabled, ...props }: MotionTextareaProps) {
  const { hover, duration } = useMotionFeedback();
  return <m.textarea whileFocus={disabled ? undefined : hover} transition={{ duration }} {...props} disabled={disabled} />;
}
