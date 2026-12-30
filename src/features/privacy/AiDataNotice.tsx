import { useId } from "react";
import { Button } from "@/components/ui/button";
import { settingsLink } from "@/features/settings/lib/settings-link";
import type { AiDataNoticeProps } from "./types/ai-data-notice";
import "./privacy.css";

const FILES_STAY = "Deine Videos und Töne bleiben hier.";
const FOOTAGE = "Aus deinen Videos gehen einzelne Bilder und das Gesprochene als Text mit. Die Dateien selbst bleiben hier.";

export function AiDataNotice({ recipient, onAccept }: AiDataNoticeProps) {
  const id = useId();
  return <section className="ai-data-notice" aria-labelledby={id}>
    <strong id={id}>Was an {recipient.name} geht</strong>
    <p role="alert">Deine Nachrichten, das Gespräch und Angaben aus dem Projekt: Namen, Texte, Zeiten, Speicherorte und Vorschaubilder. Von einer Stilvorlage nur einzelne Bilder. {recipient.footage ? FOOTAGE : FILES_STAY}</p>
    <div>
      <Button asChild size="sm" variant="ghost"><a href={settingsLink("privacy")}>Datenschutz</a></Button>
      <Button size="sm" variant="default" onClick={onAccept}>Verstanden</Button>
    </div>
  </section>;
}
