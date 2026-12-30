import { ArrowDown, ArrowUp, FolderOpen, MoreHorizontal } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { openExport } from "@/editor/lib/open-export";
import { useDensity } from "@/hooks/use-density";
import type { StudioProjectMenuProps } from "./types/studio-sidebar";

export function StudioProjectMenu({ open, reachable, project, first, last, onMenu, onMove, onClosed }: StudioProjectMenuProps) {
  const density = useDensity();
  const { path } = project;
  return <DropdownMenu open={open} onOpenChange={onMenu}>
    <DropdownMenuTrigger asChild><IconButton size="icon-xs" tabIndex={reachable ? 0 : -1} icon={<MoreHorizontal size={14} />} title={`Aktionen für ${project.name}`} tooltip="Ordner zeigen oder verschieben" tooltipSide="top" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="l8-dropdown min-w-48" data-density={density} onCloseAutoFocus={(event) => { event.preventDefault(); onClosed(); }}>
      {path !== null && <DropdownMenuItem onSelect={() => void openExport(path, true)}><FolderOpen />Projektordner zeigen</DropdownMenuItem>}
      <DropdownMenuItem disabled={first} onSelect={() => onMove(-1)}><ArrowUp />Nach oben</DropdownMenuItem>
      <DropdownMenuItem disabled={last} onSelect={() => onMove(1)}><ArrowDown />Nach unten</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
