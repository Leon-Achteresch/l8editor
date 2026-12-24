import { ImagePlus, LayoutTemplate, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GUIDE_TOPICS } from "@/features/guide/lib/guide-topics";
import { openGuide } from "@/features/guide/lib/open-guide";
import type { EmptyTimelineStartProps } from "./types/empty-start";

const [FIRST_GUIDE] = GUIDE_TOPICS;

export function EmptyTimelineStart({ busy, execute, onTemplates }: EmptyTimelineStartProps) {
  return <div className="timeline-empty-start">
    <p>Zieh Bilder, Videos oder Musik hierher.</p>
    <div>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => { void execute("file.import"); }}><ImagePlus aria-hidden="true" />Medien wählen …</Button>
      {onTemplates && <Button size="sm" variant="secondary" disabled={busy} onClick={onTemplates}><LayoutTemplate aria-hidden="true" />Vorlage wählen …</Button>}
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => openGuide(FIRST_GUIDE)}><Sprout aria-hidden="true" />Führung starten</Button>
    </div>
  </div>;
}
