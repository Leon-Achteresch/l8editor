import { ChevronRight, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatReleaseDate } from "@/features/release-notes/lib/format-release-date";
import { useStudioSkills } from "./lib/skills-store";
import type { StudioFoundSkillsProps } from "./types/studio-skill-props";

export function StudioFoundSkills({ found }: StudioFoundSkillsProps) {
  const busy = useStudioSkills((state) => state.busy);
  const look = useStudioSkills((state) => state.look);
  const { words, repositories, message } = found;
  return <section className="studio-skill-found" aria-label={`Auf GitHub zu „${words}“`}>
    <h3>Auf GitHub zu „{words}“</h3>
    <ul>{repositories.map(({ repository, description, stars, license, updated, url }) => <li key={url}>
      <Button variant="ghost" disabled={busy} onClick={() => void look(url)}>
        <span className="studio-skill-text" title={description}><strong>{repository}</strong><small>{description}</small>
          <small className="studio-skill-source"><Star size={11} aria-label="Sterne" />{stars.toLocaleString("de-DE")} · {license ?? "Lizenz unklar"}{updated && ` · geändert ${formatReleaseDate(updated)}`}</small></span>
        <ChevronRight size={14} aria-hidden="true" />
      </Button>
    </li>)}</ul>
    {message && <p className="studio-skill-none" role="status">{message}</p>}
  </section>;
}
