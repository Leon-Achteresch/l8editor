import type { HTMLMotionProps } from "motion/react";

export type MotionButtonProps = HTMLMotionProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "small" | "medium" | "large";
};
