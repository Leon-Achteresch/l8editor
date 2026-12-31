import { Archive, Mail, Pin, Trash2 } from "lucide-react";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut } from "@/components/ui/dropdown-menu";
import type { StudioChosenMenuItemsProps } from "./types/studio-sidebar";

export function StudioChosenMenuItems({ chosen, actions }: StudioChosenMenuItemsProps) {
  return <>
    <DropdownMenuLabel>{chosen.length} Chats</DropdownMenuLabel>
    <DropdownMenuItem onSelect={() => actions.pin(chosen, true)}><Pin />Anheften</DropdownMenuItem>
    <DropdownMenuItem onSelect={() => actions.mark(chosen, true)}><Mail />Als ungelesen markieren</DropdownMenuItem>
    <DropdownMenuItem onSelect={() => actions.archive(chosen, true)}><Archive />Archivieren</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(chosen)}><Trash2 />Löschen<DropdownMenuShortcut>Entf</DropdownMenuShortcut></DropdownMenuItem>
  </>;
}
