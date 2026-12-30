import { ChevronsDownUp, ChevronsUpDown, ListFilter } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDensity } from "@/hooks/use-density";
import { useThreadListStore } from "./lib/thread-list-store";
import type { StudioListMenuProps } from "./types/studio-sidebar";

const SORTS = [{ value: "used", label: "Zuletzt benutzt" }, { value: "created", label: "Zuletzt erstellt" }, { value: "own", label: "Eigene Reihenfolge" }] as const;

export function StudioListMenu({ projects }: StudioListMenuProps) {
  const density = useDensity();
  const { sort, closed, setSort, closeAll } = useThreadListStore();
  const allClosed = projects.length > 0 && projects.every((key) => closed.includes(key));
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><IconButton size="icon-sm" className="studio-list-menu" icon={<ListFilter size={16} strokeWidth={1.75} />} title="Liste ordnen" tooltip="Sortieren und Projekte einklappen" tooltipSide="top" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="l8-dropdown min-w-52" data-density={density}>
      <DropdownMenuLabel>Sortieren</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={sort} onValueChange={(value) => { const next = SORTS.find((option) => option.value === value); if (next) setSort(next.value); }}>
        {SORTS.map(({ value, label }) => <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
      {projects.length > 0 && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => closeAll(allClosed ? [] : projects)}>{allClosed ? <ChevronsUpDown /> : <ChevronsDownUp />}{allClosed ? "Projekte ausklappen" : "Projekte einklappen"}</DropdownMenuItem>
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
