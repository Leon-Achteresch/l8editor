import { Crosshair, Undo2, UserMinus } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { PersonBadge } from "./PersonBadge";
import { removeParticipant, setRole, takeBackChanges } from "./lib/collab-api";
import { follow, useCollabStore } from "./lib/collab-store";
import type { PersonRowProps } from "./types/view";

const ROLES = [{ value: "edit", label: "darf bearbeiten" }, { value: "watch", label: "sieht zu" }];

export function PersonRow({ person, you, hosting, onAction }: PersonRowProps) {
  const following = useCollabStore((state) => state.following === person.id);
  const own = person.id === you;
  const host = person.id === 0;
  const choosing = hosting && !host && !person.left;
  const state = person.left ? "ist gegangen" : !person.connected ? "getrennt" : host ? "Gastgeber" : person.role === "watch" ? "sieht zu" : "bearbeitet";
  return <li className="person-row">
    <PersonBadge person={person} />
    <span className="person-name"><strong>{person.name}{own && " (du)"}</strong>{!(choosing && person.connected) && <span>{state}</span>}</span>
    {choosing && <StudioSelect aria-label={`Rolle von ${person.name}`} value={person.role} options={ROLES}
      onValueChange={(role) => onAction(() => setRole(person.id, role === "watch" ? "watch" : "edit"))} />}
    {!own && person.connected && <IconButton size="icon-sm" icon={<Crosshair size={14} />} title="Folgen" tooltip={`Ansicht und Abspielkopf von ${person.name} mitverfolgen`} aria-pressed={following}
      onClick={() => { follow(following ? null : person.id); useCollabStore.setState({ panelOpen: false }); }} />}
    {hosting && !host && <IconButton size="icon-sm" icon={<Undo2 size={14} />} title="Änderungen zurücknehmen" tooltip={`Alles zurücknehmen, was ${person.name} geändert hat`} onClick={() => onAction(() => takeBackChanges(person.id))} />}
    {hosting && !host && <IconButton size="icon-sm" icon={<UserMinus size={14} />} title={person.left ? "Ausblenden" : "Entfernen"} tooltip={person.left ? "Aus der Liste nehmen" : `${person.name} aus der Sitzung entfernen`} onClick={() => onAction(() => removeParticipant(person.id))} />}
  </li>;
}
