import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { InviteCode } from "./InviteCode";
import { PersonBadge } from "./PersonBadge";
import { PersonRow } from "./PersonRow";
import { useCollabAction } from "./hooks/use-collab-action";
import { leaveSession } from "./lib/collab-api";
import { isRunning, useCollabStore } from "./lib/collab-store";
import { mediaMessage } from "./lib/end-message";

const SHOWN = 4;

export function CollabPeople() {
  const running = useCollabStore(isRunning);
  const status = useCollabStore((state) => state.status);
  const open = useCollabStore((state) => state.panelOpen);
  const { pending, error, run } = useCollabAction();
  if (!running) return null;
  const hosting = status.role === "host";
  const people = status.participants;
  const present = people.filter((person) => !person.left).length;
  const media = hosting ? mediaMessage(status) : null;
  const reconnecting = status.phase === "reconnecting";
  return <Popover open={open} onOpenChange={(panelOpen) => useCollabStore.setState({ panelOpen })}>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="sm" className="collab-people" data-collab-control="" aria-label={`Gemeinsame Sitzung, ${present === 1 ? "1 Person" : `${present} Personen`}`}>
        {people.slice(0, SHOWN).map((person) => <PersonBadge key={person.id} person={person} />)}
        {people.length > SHOWN && <span>+{people.length - SHOWN}</span>}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" collisionPadding={12} className="collab-panel" data-collab-control="" aria-label="Gemeinsame Sitzung">
      <strong><GlossaryTerm>Gemeinsame Sitzung</GlossaryTerm></strong>
      {reconnecting && <p role="status" className="studio-note">Verbindung unterbrochen. Wird wiederhergestellt …</p>}
      {!hosting && !reconnecting && !status.mayEdit && <p className="studio-note">Du siehst zu. Bearbeiten kann der Gastgeber freigeben.</p>}
      {hosting && <InviteCode code={status.code} seconds={status.codeSeconds} onAction={(work) => { void run(work); }} />}
      <ul className="person-list">{people.map((person) => <PersonRow key={person.id} person={person} you={status.you} hosting={hosting} onAction={(work) => { void run(work); }} />)}</ul>
      {media && <p className="studio-note">{media}</p>}
      {error && <p role="alert" className="studio-error">{error}</p>}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => { void run(leaveSession); }}>{hosting ? "Sitzung beenden" : "Sitzung verlassen"}</Button>
    </PopoverContent>
  </Popover>;
}
