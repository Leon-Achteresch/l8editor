import type { ComponentProps, ReactElement } from "react";
import type { Button } from "@/components/ui/button";

export type IconButtonProps = Omit<
  ComponentProps<typeof Button>,
  "children" | "title" | "aria-label" | "aria-labelledby" | "asChild" | "size"
> & {
  icon: ReactElement;
  title: string;
  tooltip: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  size?: "icon" | "icon-xs" | "icon-sm" | "icon-lg";
};
