import { useRef } from "react";
import { ArrowDown, ArrowUp, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { TrackMenuProps } from "./types/track-header";

export function TrackMenu({ track, label, busy, actions, onRename }: TrackMenuProps) {
  const renaming = useRef(false);
  const startRename = (event: Event) => {
    if (!renaming.current) return;
    renaming.current = false;
    event.preventDefault();
    onRename();
  };
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><IconButton size="icon-xs" icon={<Ellipsis size={12} />} title={`Spurmenü ${label}`} tooltip="Spur umbenennen, verschieben oder löschen" disabled={busy} /></DropdownMenuTrigger>
    <DropdownMenuContent align="start" data-density="compact" onCloseAutoFocus={startRename}>
      <DropdownMenuItem onSelect={() => { renaming.current = true; }}><Pencil size={13} aria-hidden="true" />Umbenennen</DropdownMenuItem>
      <DropdownMenuItem disabled={!actions.canMove(track.id, -1)} onSelect={() => actions.move(track.id, -1)}><ArrowUp size={13} aria-hidden="true" />Nach oben</DropdownMenuItem>
      <DropdownMenuItem disabled={!actions.canMove(track.id, 1)} onSelect={() => actions.move(track.id, 1)}><ArrowDown size={13} aria-hidden="true" />Nach unten</DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(track.id)}><Trash2 size={13} aria-hidden="true" />{track.layers.length ? "Spur mit Clips löschen" : "Spur löschen"}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
