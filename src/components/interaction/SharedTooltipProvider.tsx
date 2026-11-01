import type { PropsWithChildren } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SharedTooltipContext } from "./lib/shared-tooltip-context";

export function SharedTooltipProvider({ children }: PropsWithChildren) {
  return <TooltipProvider><SharedTooltipContext value>{children}</SharedTooltipContext></TooltipProvider>;
}
