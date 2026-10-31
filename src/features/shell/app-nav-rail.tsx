import { IconButton } from "@/components/interaction/IconButton";
import { Film, FolderOpen, SlidersHorizontal, Timer } from "lucide-react";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

const icons = { project: FolderOpen, composition: Film, timeline: Timer, properties: SlidersHorizontal };

export function AppNavRail() {
  return <nav className="app-nav-rail" aria-label="Arbeitsbereiche">
    {WORKSPACE_SECTIONS.map((section) => {
      const Icon = icons[section.icon];
      return <IconButton key={section.selector} className="app-icon-button" title={section.label} tooltip={section.label} tooltipSide="right" icon={<Icon size={18} strokeWidth={2} />} onClick={() => focusWorkspaceSection(section.selector)} />;
    })}
  </nav>;
}
