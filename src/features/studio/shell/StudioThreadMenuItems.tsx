import { Archive, ArchiveRestore, Columns2, Copy, FolderOpen, GitBranchPlus, Mail, MailOpen, Pencil, Pin, PinOff, Plus, Sparkles, Square, Trash2 } from "lucide-react";
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut } from "@/components/ui/dropdown-menu";
import type { StudioThreadMenuItemsProps } from "./types/studio-sidebar";

export function StudioThreadMenuItems({ thread, project, running, active, actions }: StudioThreadMenuItemsProps) {
  const { id, archived, pinned, unread, parent } = thread;
  const own = [id];
  return <>
    {!active && <DropdownMenuItem onSelect={() => actions.openBeside(id)}><Columns2 />Daneben öffnen</DropdownMenuItem>}
    {project?.path && project.exists && <DropdownMenuItem onSelect={() => actions.newThread(project.path)}><Plus />Neuer Chat im Projekt</DropdownMenuItem>}
    {running && parent && <DropdownMenuItem onSelect={() => actions.stop(id)}><Square />Stoppen</DropdownMenuItem>}
    {!parent && !archived && <DropdownMenuItem onSelect={() => actions.pin(own, !pinned)}>{pinned ? <PinOff /> : <Pin />}{pinned ? "Nicht mehr anheften" : "Anheften"}</DropdownMenuItem>}
    <DropdownMenuItem onSelect={() => actions.mark(own, !unread)}>{unread ? <MailOpen /> : <Mail />}{unread ? "Als gelesen markieren" : "Als ungelesen markieren"}</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem onSelect={() => actions.rename(id)}><Pencil />Umbenennen<DropdownMenuShortcut>F2</DropdownMenuShortcut></DropdownMenuItem>
    <DropdownMenuItem onSelect={() => actions.suggestTitle(id)}><Sparkles />Titel neu vorschlagen</DropdownMenuItem>
    {!parent && <DropdownMenuItem onSelect={() => actions.fork(id)}><GitBranchPlus />Als Variante öffnen</DropdownMenuItem>}
    <DropdownMenuItem onSelect={() => actions.copy(id)}><Copy />Verlauf kopieren</DropdownMenuItem>
    {thread.project !== null && <DropdownMenuItem onSelect={() => { if (thread.project !== null) actions.showFolder(thread.project); }}><FolderOpen />Projektordner zeigen</DropdownMenuItem>}
    <DropdownMenuSeparator />
    {!parent && <DropdownMenuItem onSelect={() => actions.archive(own, !archived)}>{archived ? <ArchiveRestore /> : <Archive />}{archived ? "Wiederherstellen" : "Archivieren"}</DropdownMenuItem>}
    <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(own)}><Trash2 />Löschen<DropdownMenuShortcut>Entf</DropdownMenuShortcut></DropdownMenuItem>
  </>;
}
