import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { MotionInputProps } from "./types/motion-input";

export function MotionInput({ disabled, ...props }: MotionInputProps) {
  const { hover, duration } = useMotionFeedback();
  return <m.input whileFocus={disabled ? undefined : hover} transition={{ duration }} {...props} disabled={disabled} />;
}
