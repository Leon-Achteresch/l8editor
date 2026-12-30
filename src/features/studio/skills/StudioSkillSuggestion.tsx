import { BookOpenText, Check } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { isSkillLink, skillLink, skillName, sourceName } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import type { StudioSkillSuggestionProps } from "./types/studio-skill-props";
import "./studio-skills.css";

export function StudioSkillSuggestion({ source, reason }: StudioSkillSuggestionProps) {
  const added = useStudioSkills((state) => state.skills.some((skill) => skill.url === source || skill.name === skillName(source)));
  const { load, setOpen, look } = useStudioSkills.getState();
  useEffect(() => { if (useStudioSkills.getState().status === "loading") void load(); }, [load]);
  return <section className="studio-suggestion" aria-label={`Vorschlag: Skill ${skillName(source)}`}>
    <BookOpenText size={16} strokeWidth={1.75} aria-hidden="true" />
    <span className="studio-skill-text"><strong>Skill „{skillName(source)}“</strong>{reason && <small>{reason}</small>}<small className="studio-skill-source">{sourceName(source)}</small></span>
    {!isSkillLink(source) ? null : added ? <span className="studio-suggestion-done"><Check size={13} aria-hidden="true" />Hinzugefügt</span> : <Button size="sm" variant="outline" onClick={() => { setOpen(true); void look(skillLink(source)); }}>Ansehen</Button>}
  </section>;
}
