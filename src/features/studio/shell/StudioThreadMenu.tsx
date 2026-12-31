import { MoreHorizontal } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDensity } from "@/hooks/use-density";
import { StudioChosenMenuItems } from "./StudioChosenMenuItems";
import { StudioThreadMenuItems } from "./StudioThreadMenuItems";
import type { StudioThreadMenuProps } from "./types/studio-sidebar";

export function StudioThreadMenu({ open, reachable, chosen, onMenu, onClosed, ...items }: StudioThreadMenuProps) {
  const density = useDensity();
  const { thread, actions } = items;
  const together = chosen.length > 1 && chosen.includes(thread.id);
  return <DropdownMenu open={open} onOpenChange={onMenu}>
    <DropdownMenuTrigger asChild><IconButton size="icon-xs" tabIndex={reachable ? 0 : -1} icon={<MoreHorizontal size={14} />} title={`Aktionen für ${thread.title}`} tooltip="Anheften, umbenennen, archivieren und mehr" tooltipSide="top" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="l8-dropdown min-w-56" data-density={density} onCloseAutoFocus={(event) => { event.preventDefault(); onClosed(); }}>
      {together ? <StudioChosenMenuItems chosen={chosen} actions={actions} /> : <StudioThreadMenuItems {...items} />}
    </DropdownMenuContent>
  </DropdownMenu>;
}
