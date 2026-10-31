import { m } from "motion/react";
import type { MotionTextareaProps } from "./types/motion-textarea";

export function MotionTextarea({ disabled, ...props }: MotionTextareaProps) {
  return <m.textarea data-studio-control="field" {...props} disabled={disabled} />;
}
