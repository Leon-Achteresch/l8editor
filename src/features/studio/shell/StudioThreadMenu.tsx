import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDensity } from "@/hooks/use-density";
import type { StudioThreadMenuProps } from "./types/studio-sidebar";

export function StudioThreadMenu({ open, reachable, title, archived, onMenu, onNewThread, onRename, onArchive, onDelete, onClosed }: StudioThreadMenuProps) {
  const density = useDensity();
  return <DropdownMenu open={open} onOpenChange={onMenu}>
    <DropdownMenuTrigger asChild><IconButton size="icon-xs" tabIndex={reachable ? 0 : -1} icon={<MoreHorizontal size={14} />} title={`Aktionen für ${title}`} tooltip="Umbenennen, archivieren oder löschen" tooltipSide="top" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="l8-dropdown min-w-44" data-density={density} onCloseAutoFocus={(event) => { event.preventDefault(); onClosed(); }}>
      {onNewThread && <DropdownMenuItem onSelect={onNewThread}><Plus />Neuer Chat im Projekt</DropdownMenuItem>}
      <DropdownMenuItem onSelect={onRename}><Pencil />Umbenennen</DropdownMenuItem>
      <DropdownMenuItem onSelect={onArchive}>{archived ? <ArchiveRestore /> : <Archive />}{archived ? "Wiederherstellen" : "Archivieren"}</DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 />Löschen …</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
