import { useContext } from "react";
import { AccountControlContext } from "@/auth/lib/account-control-context";
import { IconButton } from "@/components/interaction/IconButton";
import { Film, FolderOpen, LayoutGrid, SlidersHorizontal, Timer } from "lucide-react";
import { ProjectMenuContext } from "./lib/project-menu-context";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

const icons = { project: FolderOpen, composition: Film, timeline: Timer, properties: SlidersHorizontal };

export function AppNavRail() {
  const accountControl = useContext(AccountControlContext);
  const actions = useContext(ProjectMenuContext);
  const overview = actions.find((action) => action.id === "app.projects");
  return <nav className="app-nav-rail" aria-label="Arbeitsbereiche">
    {overview && <IconButton className="app-icon-button" title="Projekte & Kompositionen" tooltip="Projekte & Kompositionen" tooltipSide="right" icon={<LayoutGrid size={18} strokeWidth={2} />} disabled={overview.disabled} onClick={overview.onSelect} aria-haspopup="dialog" />}
    {WORKSPACE_SECTIONS.map((section) => {
      const Icon = icons[section.icon];
      return <IconButton key={section.selector} className="app-icon-button" title={section.label} tooltip={section.label} tooltipSide="right" icon={<Icon size={18} strokeWidth={2} />} onClick={() => focusWorkspaceSection(section.selector)} />;
    })}
    {accountControl && <div className="app-nav-account">{accountControl}</div>}
  </nav>;
}
