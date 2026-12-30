import type { FocusEvent, PointerEvent } from "react";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StudioHintProps } from "./types/studio-composer";

function isInside({ currentTarget, target }: FocusEvent | PointerEvent) {
  return target instanceof Node && currentTarget.contains(target);
}

export function StudioHint({ text, children }: StudioHintProps) {
  return <SharedTooltipProvider><Tooltip>
    <TooltipTrigger asChild onFocus={(event) => { if (!isInside(event) || !event.target.matches(":focus-visible")) event.preventDefault(); }}
      onPointerMove={(event) => { if (!isInside(event)) event.preventDefault(); }}>{children}</TooltipTrigger>
    <TooltipContent side="top" sideOffset={8} collisionPadding={8}>{text}</TooltipContent>
  </Tooltip></SharedTooltipProvider>;
}
