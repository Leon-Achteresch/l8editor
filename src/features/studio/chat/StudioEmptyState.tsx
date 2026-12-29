import { Captions, Clapperboard, Music, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StudioEmptyStateProps } from "./types/studio-chat-props";

const STARTS = [
  { icon: Sparkles, title: "Motion-Video aus Text", text: "Mach ein Motion-Video, 15 Sekunden, 16:9.\nThema: \nAussage am Ende: " },
  { icon: Captions, title: "Sprechvideo schneiden", text: "Schneide mein Sprechvideo: Pausen und Versprecher raus, Hochformat 9:16, Untertitel Wort für Wort und ein Titel am Anfang. Exportiere es danach." },
  { icon: Music, title: "Clips im Takt der Musik", text: "Bau aus meinen Clips eine Montage im Takt der Musik, 30 Sekunden. Nimm von jedem Clip die beste Stelle." },
  { icon: Clapperboard, title: "Produkt vorstellen", text: "Mach ein Video, das mein Produkt vorstellt, 20 Sekunden, für Instagram.\nProdukt: \nDrei Vorteile: " },
] as const;

export function StudioEmptyState({ onPick }: StudioEmptyStateProps) {
  return <section className="studio-empty" aria-labelledby="studio-empty-title">
    <h2 id="studio-empty-title">Was für ein Video soll es werden?</h2>
    <p>Beschreib es einfach. Clips, Bilder und Musik ziehst du hier hinein.</p>
    <ul aria-label="Startpunkte">{STARTS.map(({ icon: Icon, title, text }) => <li key={title}>
      <Button variant="outline" onClick={() => onPick(text)}><Icon aria-hidden="true" />{title}</Button>
    </li>)}</ul>
  </section>;
}
