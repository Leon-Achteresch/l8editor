import { ArrowLeft } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { GuideCardFrame } from "./GuideCardFrame";
import { useGuideStore } from "./lib/guide-store";
import type { GuideFinishedProps } from "./types/guide-view";

export function GuideFinished({ run, target }: GuideFinishedProps) {
  const { back, close } = useGuideStore();
  const skipped = run.marks.filter((mark) => mark === "skipped").length;
  return <GuideCardFrame title={`Führung: ${run.guide.title}`} heading="Geschafft" target={target} closeTitle="Schließen" onClose={close}>
    <div className="guide-card-text" aria-live="polite" aria-atomic="true">
      <p>{run.guide.title}: fertig.</p>
      <small>{skipped === 0 ? "Mit „Rückgängig“ nimmst du jeden Schritt einzeln zurück." : `${skipped} von ${run.marks.length} Schritten übersprungen.`}</small>
    </div>
    <footer className="guide-card-actions">
      <IconButton icon={<ArrowLeft />} title="Zurück" tooltip="Letzten Schritt noch einmal zeigen" onClick={back} />
      <span className="guide-card-spacer" />
      <Button size="sm" onClick={close}>Fertig</Button>
    </footer>
  </GuideCardFrame>;
}
