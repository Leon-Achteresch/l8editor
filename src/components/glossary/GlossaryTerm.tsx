import { memo } from "react";
import type { MouseEvent } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { OPEN_OVERLAY } from "@/components/motion/lib/palette-shortcut";
import { useUiStore } from "@/stores/ui-store";
import { GlossaryNote } from "./GlossaryNote";
import { explainInPlace } from "./lib/current-term";
import { glossaryIdFor } from "./lib/glossary";
import { openGlossary } from "./lib/open-glossary-event";
import type { GlossaryTermProps } from "./types/glossary";
import "./glossary.css";

const SETTLE_MS = 450;
const ACTION = "button, [role=menuitem]";

export const GlossaryTerm = memo(function GlossaryTerm({ id, side = "top", children }: GlossaryTermProps) {
  const explainTerms = useUiStore((state) => state.explainTerms);
  const term = id === undefined ? glossaryIdFor(children) : id;
  if (!term || !explainTerms) return <span title={children} data-term={term ?? undefined}>{children}</span>;
  const explainOnTouch = (event: MouseEvent<HTMLElement>) => {
    const { nativeEvent: native, currentTarget } = event;
    if (!("pointerType" in native) || native.pointerType !== "touch" || currentTarget.closest(ACTION)) return;
    event.preventDefault();
    if (document.querySelector(OPEN_OVERLAY)) explainInPlace(currentTarget);
    else openGlossary(term);
  };
  return <TooltipProvider delayDuration={SETTLE_MS} skipDelayDuration={0} disableHoverableContent>
    <Tooltip>
      <TooltipTrigger asChild><span className="glossary-term" data-term={term} onClick={explainOnTouch}>{children}</span></TooltipTrigger>
      <TooltipContent side={side} align="start" sideOffset={6} collisionPadding={8}><GlossaryNote id={term} heading /></TooltipContent>
    </Tooltip>
  </TooltipProvider>;
});
