import { CornerDownLeft, GripVertical, Pencil, Trash2 } from "lucide-react";
import type { KeyboardEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { fileName } from "@/lib/file-name";
import { useStudioChat } from "./hooks/use-studio-chat";
import type { StudioQueueRowProps } from "./types/studio-chat-props";

const KINDS = { message: null, answer: "Deine Antwort", continue: "Weitermachen" };
const STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };

export function StudioQueueRow({ message, position, count, running, onGrab }: StudioQueueRowProps) {
  const move = useStudioChat((state) => state.moveQueued);
  const edit = useStudioChat((state) => state.editQueued);
  const remove = useStudioChat((state) => state.removeQueued);
  const sendNow = useStudioChat((state) => state.sendNow);
  const { id, kind, text, files, state } = message;
  const label = KINDS[kind] ?? text;
  const elsewhere = useStudioChat(({ target }) => message.provider !== null && target !== null && message.provider.recipient?.key !== target.recipient?.key);
  const goal = message.provider?.recipient ? `an ${message.provider.recipient.name}` : "bleibt auf deinem Gerät";
  const onKeyDown = (event: KeyboardEvent) => {
    const by = STEPS[event.key];
    if (!by) return;
    event.preventDefault();
    move(id, by);
  };
  return <li data-message={id} data-state={state}>
    <IconButton icon={<GripVertical size={13} />} title={`Verschieben, ${position} von ${count}`} tooltip="Ziehen oder Pfeiltasten" tooltipSide="top" size="icon-xs" className="studio-queue-grip" disabled={count < 2} onKeyDown={onKeyDown} onPointerDown={() => onGrab(id)} />
    <span className="studio-queue-text" title={label}>{label}{files.length > 0 && <small>{files.length === 1 ? fileName(files[0]) : `${files.length} Dateien`}</small>}</span>
    {elsewhere && state === "planned" && <small className="studio-queue-goal">{goal}</small>}
    {state === "failed" && <small className="studio-queue-state">Fehlgeschlagen</small>}
    <IconButton icon={<CornerDownLeft size={13} />} title="Jetzt senden" tooltip={running ? "Stoppt, wenn nötig, die laufende Antwort" : "Sofort senden"} tooltipSide="top" size="icon-xs" onClick={() => sendNow(id)} />
    {kind === "message" && <IconButton icon={<Pencil size={13} />} title="Bearbeiten" tooltip="Zurück ins Eingabefeld" tooltipSide="top" size="icon-xs" onClick={() => edit(id)} />}
    <IconButton icon={<Trash2 size={13} />} title="Löschen" tooltip="Aus der Warteschlange nehmen" tooltipSide="top" size="icon-xs" onClick={() => remove(id)} />
  </li>;
}
