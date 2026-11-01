import { useContext } from "react";
import { CommandPalette } from "@/components/motion/command-palette";
import { commandIcon } from "./lib/command-icon";
import { formatCommandShortcut } from "./lib/command-shortcut";
import { ProjectMenuContext } from "./lib/project-menu-context";
import type { WorkspaceSearchProps } from "./types/workspace-search";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

export function WorkspaceSearch({ open, onOpenChange }: WorkspaceSearchProps) {
  const actions = useContext(ProjectMenuContext);
  const items = open ? [
    ...actions,
    ...WORKSPACE_SECTIONS.filter((section) => !actions.some((action) => action.id === `panel.${section.selector}`)).map((section) => ({
      id: section.selector, label: section.label, group: "Fenster", onSelect: () => focusWorkspaceSection(section.selector),
    })),
    { id: "app.updates", label: "App & Updates", group: "Hilfe", onSelect: () => { window.location.hash = "/settings/desktop"; } },
  ] : [];
  return <CommandPalette open={open} onOpenChange={onOpenChange} shortcut="shift+p"
    label="Befehlszentrale" className="l8-command-center" backdropClassName="l8-command-center-backdrop" placeholder="Befehl suchen …"
    emptyMessage="Keine passenden Befehle gefunden."
    categories={[...new Set(items.map((item) => item.group).filter((group) => group !== undefined))]}
    items={items.map((item) => ({ ...item, icon: commandIcon(item.id, item.group), hint: formatCommandShortcut("hint" in item ? item.hint : undefined) }))} />;
}
