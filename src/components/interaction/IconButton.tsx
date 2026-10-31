import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { IconButtonProps } from "./types/icon-button";

export function IconButton({
  icon, title, tooltip, tooltipSide = "bottom", type = "button", variant = "ghost", size = "icon", ...props
}: IconButtonProps) {
  return <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button {...props} type={type} variant={variant} size={size} aria-label={title}>
          <span aria-hidden="true" className="inline-flex">{icon}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide} sideOffset={8} className="studio-tooltip flex-col items-start gap-1">
        <strong className="font-semibold">{title}</strong>
        {tooltip !== title && <span>{tooltip}</span>}
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>;
}
