import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { GuideCoach } from "./GuideCoach";
import { GuideFinished } from "./GuideFinished";
import { GuidePointer } from "./GuidePointer";
import { GuideRing } from "./GuideRing";
import { useGuideHop } from "./hooks/use-guide-hop";
import { useGuideLayer } from "./hooks/use-guide-layer";
import { coveringDialog, findAnchor, rectOf } from "./lib/guide-dom";
import { around, scrollEdge } from "./lib/guide-placement";
import type { GuideOverlayProps } from "./types/guide-view";
import "./guide.css";

export function GuideOverlay({ run, world }: GuideOverlayProps) {
  const hop = useGuideHop(run, world);
  const layer = useGuideLayer(hop?.element ?? null);
  const running = run.status === "running";
  const rect = running && hop?.rect ? hop.reason === "scroll" ? scrollEdge(hop.rect, hop.direction) : hop.rect : null;
  const beside = running ? null : coveringDialog(null) ?? findAnchor("preview.play", null);
  return createPortal(<div ref={layer} className="guide-layer" aria-live="off">
    <AnimatePresence>
      {hop && rect && <GuideRing key="ring" hop={hop} rect={rect} />}
      {hop && rect && <GuidePointer key="pointer" hop={hop} rect={rect} />}
    </AnimatePresence>
    {running ? <GuideCoach run={run} world={world} hop={hop} target={rect && around([rect, ...(hop?.lists ?? [])])} />
      : <GuideFinished run={run} target={beside && rectOf(beside)} />}
  </div>, document.body);
}
