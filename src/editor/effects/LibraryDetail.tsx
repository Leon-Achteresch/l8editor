import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { LibraryDetailProps } from "./types/effect-library";

export function LibraryDetail({ entry, context, pending, onApply }: LibraryDetailProps) {
  const { reveal } = useMotionFeedback();
  return <div className="effect-library-detail">
    <AnimatePresence mode="wait" initial={false}>
      <m.div {...reveal} key={entry.key} className="effect-library-detail-copy">
        <small>{entry.kind === "preset" ? "ANIMATIONSVORLAGE" : "EFFEKT"} / {entry.category}</small>
        <strong>{entry.name}</strong>
        {entry.description && <p>{entry.description}</p>}
        {entry.error && <p role="alert" className="effect-library-error">{entry.error}</p>}
      </m.div>
    </AnimatePresence>
    <div className="effect-library-destination"><Layers size={12} aria-hidden="true" /><span>{context ? `Ziel: ${context.layerName ?? `Ebene #${context.layer}`}${entry.kind === "preset" ? ` · ab ${context.time.toLocaleString("de-DE", { maximumFractionDigits: 2 })} s` : ""}` : "Wähle eine Ebene zum Anwenden."}</span></div>
    <Button {...guideAnchor("effects.apply", entry.name)} disabled={!context || context.busy || pending || Boolean(entry.error)} onClick={onApply} size="sm">
      <Sparkles size={13} aria-hidden="true" />{pending ? "Wird angewendet …" : entry.kind === "effectValues" ? "Startwerte hinzufügen" : entry.kind === "effect" ? "Effekt anwenden" : "Vorlage anwenden"}<ArrowRight size={13} aria-hidden="true" />
    </Button>
  </div>;
}
