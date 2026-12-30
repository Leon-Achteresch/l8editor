import { Button } from "@/components/ui/button";
import { STARTING_POINTS } from "./lib/starting-points";
import type { StudioEmptyStateProps } from "./types/studio-chat-props";

export function StudioEmptyState({ onPick }: StudioEmptyStateProps) {
  return <section className="studio-empty" aria-labelledby="studio-empty-title">
    <h2 id="studio-empty-title">Was für ein Video soll es werden?</h2>
    <p>Beschreib es einfach. Clips, Bilder und Musik ziehst du hier hinein.</p>
    <ul aria-label="Startpunkte">{STARTING_POINTS.map(({ icon: Icon, title, text }) => <li key={title}>
      <Button variant="outline" onClick={() => onPick(text)}><Icon aria-hidden="true" />{title}</Button>
    </li>)}</ul>
  </section>;
}
