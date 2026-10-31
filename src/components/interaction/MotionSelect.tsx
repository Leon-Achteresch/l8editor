import { m } from "motion/react";
import type { MotionSelectProps } from "./types/motion-select";

export function MotionSelect({ disabled, ...props }: MotionSelectProps) {
  return <m.select data-studio-control="field" {...props} disabled={disabled} />;
}
