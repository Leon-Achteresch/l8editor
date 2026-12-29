import { X } from "lucide-react";
import { m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { EASE_SMOOTH_OUT } from "@/lib/ease";
import { useCardPlace } from "./hooks/use-card-place";
import type { GuideCardFrameProps } from "./types/guide-view";

export function GuideCardFrame({ title, heading, target, onClose, closeTitle, children }: GuideCardFrameProps) {
  const { card, place, moved } = useCardPlace(target);
  return <m.section ref={card} className="guide-card" role="region" aria-label={title} data-density="compact" tabIndex={-1} aria-keyshortcuts="F6" data-guide-focus
    initial={{ opacity: 0 }} animate={{ ...place, opacity: place ? 1 : 0 }} transition={{ duration: moved ? 0.32 : 0, ease: EASE_SMOOTH_OUT, opacity: { duration: 0.18 } }}>
    <SharedTooltipProvider>
      <header className="guide-card-header">
        <span>{heading}<span className="sr-only">. F6 wechselt zwischen diesem Hinweis und dem Element.</span></span>
        <IconButton icon={<X />} size="icon-xs" title={closeTitle} tooltip={closeTitle} onClick={onClose} />
      </header>
      {children}
    </SharedTooltipProvider>
  </m.section>;
}
