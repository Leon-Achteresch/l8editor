import { Button } from "@/components/ui/button";
import { Suspense, useContext } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LazyGlossaryNote } from "@/components/glossary/LazyGlossaryNote";
import { SharedTooltipProvider } from "./SharedTooltipProvider";
import { SharedTooltipContext } from "./lib/shared-tooltip-context";
import { IconGraphic } from "./IconGraphic";
import type { IconButtonProps } from "./types/icon-button";

export function IconButton({
  icon, title, tooltip, term, tooltipSide = "bottom", type = "button", variant = "ghost", size = "icon", ...props
}: IconButtonProps) {
  const shared = useContext(SharedTooltipContext);
  const control = <Tooltip disableHoverableContent={Boolean(term) || undefined}>
      <TooltipTrigger asChild onFocus={(event) => { if (!event.currentTarget.matches(":focus-visible")) event.preventDefault(); }}>
        <Button {...props} data-term={term} type={type} variant={variant} size={size} aria-label={title} aria-description={tooltip !== title ? tooltip : undefined}>
          <IconGraphic icon={icon} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide} sideOffset={8} collisionPadding={term ? 8 : undefined} className="studio-tooltip">
        <strong className="font-semibold">{title}</strong>
        {term && <Suspense fallback={null}><LazyGlossaryNote id={term} /></Suspense>}
      </TooltipContent>
    </Tooltip>;
  return shared ? control : <SharedTooltipProvider>{control}</SharedTooltipProvider>;
}
