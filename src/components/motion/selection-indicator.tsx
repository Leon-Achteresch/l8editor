import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import type { SelectionIndicatorProps } from "./types/selection-indicator";

export function SelectionIndicator({ layoutId, className }: SelectionIndicatorProps) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      data-slot="selection-indicator"
      layoutId={layoutId}
      initial={false}
      transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
      className={cn("selection-indicator", className)}
    />
  );
}
