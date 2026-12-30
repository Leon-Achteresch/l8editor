import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioSkills } from "./lib/skills-store";

export function StudioSkillChoices() {
  const { choices, more, busy, look, back } = useStudioSkills();
  return <>
    <div className="studio-skill-list studio-skill-choices">
      <ul aria-label="Skills in dieser Quelle">{choices.map(({ name, description, folder, source }) => <li key={source}>
        <Button variant="ghost" disabled={busy} title={folder || undefined} onClick={() => void look(source)}><span className="studio-skill-text"><strong>{name}</strong>{description && <small>{description}</small>}</span><ChevronRight size={14} aria-hidden="true" /></Button>
      </li>)}</ul>
      {more > 0 && <p className="studio-skill-none">Und {more} weitere. Füg den Link zum Ordner des Skills ein, um einen davon anzusehen.</p>}
    </div>
    <footer><Button size="sm" variant="ghost" onClick={back}><ArrowLeft aria-hidden="true" />Zurück</Button></footer>
  </>;
}
