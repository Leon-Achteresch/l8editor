import { useId } from "react";
import { Button } from "@/components/ui/button";
import { settingsLink } from "@/features/settings/lib/settings-link";
import type { AiDataNoticeProps } from "./types/ai-data-notice";
import "./privacy.css";

export function AiDataNotice({ recipient, onAccept }: AiDataNoticeProps) {
  const id = useId();
  return <section className="ai-data-notice" aria-labelledby={id}>
    <strong id={id}>Was an {recipient.name} geht</strong>
    <p role="alert">Deine Nachrichten, das Gespräch und Angaben aus dem Projekt: Namen, Texte, Zeiten, Speicherorte und Vorschaubilder. Von einer Stilvorlage nur einzelne Bilder. Deine Videos und Töne bleiben hier.</p>
    <div>
      <Button asChild size="sm" variant="ghost"><a href={settingsLink("privacy")}>Datenschutz</a></Button>
      <Button size="sm" variant="default" onClick={onAccept}>Verstanden</Button>
    </div>
  </section>;
}
