import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sourceName } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import type { StudioFoundSkillsProps } from "./types/studio-skill-props";

export function StudioFoundSkills({ found }: StudioFoundSkillsProps) {
  const { skills, busy, look } = useStudioSkills();
  const installed = new Set(skills.map((skill) => skill.name));
  return <section aria-label="Gefunden">
    <h3>Gefunden</h3>
    {found.length === 0 && <p className="studio-skill-none" role="status">Nichts gefunden. Versuch ein englisches Wort.</p>}
    <ul>{found.map(({ name, description, source }) => <li key={source} className="studio-skill">
      <Button variant="ghost" className="studio-skill-open" disabled={busy} onClick={() => void look(source)}>
        <span className="studio-skill-text"><strong>{name}{installed.has(name) && <em>hinzugefügt</em>}</strong><small>{description}</small><small className="studio-skill-source">{sourceName(source)}</small></span>
        <ChevronRight size={14} aria-hidden="true" />
      </Button>
    </li>)}</ul>
  </section>;
}
