import { RefreshCw, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Switch } from "@/components/ui/switch";
import { sourceName } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import type { StudioSkillItemProps } from "./types/studio-skill-props";

export function StudioSkillItem({ skill }: StudioSkillItemProps) {
  const { name, description, enabled, source } = skill;
  const busy = useStudioSkills((state) => state.busy);
  const { enable, remove, lookForUpdate } = useStudioSkills.getState();
  return <li className="studio-skill" data-off={!enabled || undefined}>
    <span className="studio-skill-text" title={description}><strong>{name}</strong><small>{description}</small><small className="studio-skill-source">{[sourceName(source.url), source.license ?? "ohne Lizenz"].join(" · ")}</small></span>
    <span className="studio-skill-actions">
      <IconButton size="icon-sm" icon={<RefreshCw size={13} />} title={`${name} aktualisieren`} tooltip="Nach Neuem sehen und Unterschiede zeigen" disabled={busy} onClick={() => void lookForUpdate(name)} />
      <IconButton size="icon-sm" icon={<Trash2 size={13} />} title={`${name} entfernen`} tooltip="Vom Rechner löschen" onClick={() => void remove(name)} />
    </span>
    <Switch checked={enabled} aria-label={`${name} benutzen`} onCheckedChange={(checked) => void enable(name, checked)} />
  </li>;
}
