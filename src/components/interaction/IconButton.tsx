import { Button } from "@/components/ui/button";
import { useContext } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SharedTooltipProvider } from "./SharedTooltipProvider";
import { SharedTooltipContext } from "./lib/shared-tooltip-context";
import { IconGraphic } from "./IconGraphic";
import type { IconButtonProps } from "./types/icon-button";

export function IconButton({
  icon, title, tooltip, tooltipSide = "bottom", type = "button", variant = "ghost", size = "icon", ...props
}: IconButtonProps) {
  const shared = useContext(SharedTooltipContext);
  const control = <Tooltip>
      <TooltipTrigger asChild>
        <Button {...props} type={type} variant={variant} size={size} aria-label={title} aria-description={tooltip !== title ? tooltip : undefined}>
          <IconGraphic icon={icon} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide} sideOffset={8} className="studio-tooltip">
        <strong className="font-semibold">{title}</strong>
      </TooltipContent>
    </Tooltip>;
  return shared ? control : <SharedTooltipProvider>{control}</SharedTooltipProvider>;
}
