import { m } from "motion/react";
import type { MotionInputProps } from "./types/motion-input";

export function MotionInput({ disabled, ...props }: MotionInputProps) {
  return <m.input data-studio-control="field" {...props} disabled={disabled} />;
}
