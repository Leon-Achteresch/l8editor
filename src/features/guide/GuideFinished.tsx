import { ArrowLeft } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { GuideCardFrame } from "./GuideCardFrame";
import { useGuideStore } from "./lib/guide-store";
import type { GuideFinishedProps } from "./types/guide-view";

export function GuideFinished({ run, target }: GuideFinishedProps) {
  const { back, close } = useGuideStore();
  const skipped = run.marks.filter((mark) => mark === "skipped").length;
  const saving = run.guide.steps.at(-1)?.done.kind === "export" && run.marks.at(-1) !== "skipped";
  const next = saving ? "Danach liegt es in deinem Ordner." : "Mit „Rückgängig“ nimmst du jeden Schritt einzeln zurück.";
  return <GuideCardFrame title={`Führung: ${run.guide.title}`} heading="Geschafft" target={target} closeTitle="Schließen" onClose={close}>
    <div className="guide-card-text" aria-live="polite" aria-atomic="true">
      <p>{saving ? "Dein Video wird jetzt gespeichert." : `${run.guide.title}: fertig.`}</p>
      <small>{skipped === 0 ? next : `${skipped} von ${run.marks.length} Schritten übersprungen.`}</small>
    </div>
    <footer className="guide-card-actions">
      <IconButton icon={<ArrowLeft />} title="Zurück" tooltip="Letzten Schritt noch einmal zeigen" onClick={back} />
      <span className="guide-card-spacer" />
      <Button size="sm" onClick={close}>Fertig</Button>
    </footer>
  </GuideCardFrame>;
}
