import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { MotionButtonProps } from "./types/motion-button";

export function MotionButton({ disabled, variant = "secondary", size = "medium", ...props }: MotionButtonProps) {
  const { press, feedbackDuration } = useMotionFeedback();
  return <m.button data-studio-control="button" data-variant={variant} data-size={size} whileTap={disabled ? undefined : press}
    transition={{ duration: feedbackDuration }} {...props} disabled={disabled} />;
}
