import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipDesign } from "./TooltipDesign";
import type { TooltipDesignProps } from "./types/tooltip-variant";

export function TooltipExperiment({ variant }: TooltipDesignProps) {
  return <section className="dev-experiment" aria-label={`${variant.name} testen`}>
    <div className="dev-preview">
      <span className="dev-stage-label">VORSCHAU</span>
      <TooltipDesign variant={variant} />
      <span className="dev-preview-anchor" aria-hidden="true">Exportieren</span>
    </div>
    <div className="dev-test">
      <div><h2>{variant.name}</h2><p>{variant.summary}</p></div>
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="outline">Tooltip testen</Button></TooltipTrigger>
          <TooltipContent side="top" sideOffset={12} className="dev-live-tooltip"><TooltipDesign variant={variant} /></TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <p className="dev-test-hint">Hover oder Tastaturfokus · Esc schließt</p>
    </div>
  </section>;
}
