import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioSkills } from "./lib/skills-store";

export function StudioSkillChoices() {
  const { choices, busy, look, back } = useStudioSkills();
  return <>
    <ul className="studio-skill-list studio-skill-choices" aria-label="Skills in dieser Quelle">{choices.map(({ name, source }) => <li key={source}>
      <Button variant="ghost" disabled={busy} onClick={() => void look(source)}>{name}<ChevronRight size={14} aria-hidden="true" /></Button>
    </li>)}</ul>
    <footer><Button size="sm" variant="ghost" onClick={back}><ArrowLeft aria-hidden="true" />Zurück</Button></footer>
  </>;
}
