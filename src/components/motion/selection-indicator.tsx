import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { memo } from "react";
import type { SelectionIndicatorProps } from "./types/selection-indicator";

// Motion measures the whole page each time this renders, even when the selection stays where it is.
export const SelectionIndicator = memo(function SelectionIndicator({ layoutId, className }: SelectionIndicatorProps) {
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
});
