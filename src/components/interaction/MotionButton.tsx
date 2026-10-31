import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { MotionButtonProps } from "./types/motion-button";

export function MotionButton({ disabled, ...props }: MotionButtonProps) {
  const { hover, press, duration } = useMotionFeedback();
  return <m.button whileHover={disabled ? undefined : hover} whileTap={disabled ? undefined : press}
    transition={{ duration }} {...props} disabled={disabled} />;
}
