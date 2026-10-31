import { useContext } from "react";
import { BrandLogo } from "@/brand/BrandLogo";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ProjectMenuContext } from "./lib/project-menu-context";

export function ProjectMenu() {
  const actions = useContext(ProjectMenuContext);
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <IconButton className="app-header-brand" icon={<BrandLogo compact />} title="Projektmenü" tooltip="Projektmenü" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={8} className="l8-dropdown w-60">
      {actions.length ? actions.map((action) => <DropdownMenuItem key={action.id} disabled={action.disabled} onSelect={action.onSelect}>{action.label}</DropdownMenuItem>) : <DropdownMenuItem disabled>Kein Projekt geöffnet</DropdownMenuItem>}
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild><a href="#/settings/desktop">App & Updates</a></DropdownMenuItem>
      <DropdownMenuItem asChild><a href="#/">Arbeitsbereich</a></DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
