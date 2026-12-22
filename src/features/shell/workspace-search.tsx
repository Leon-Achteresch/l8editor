import { useContext } from "react";
import { CommandPalette } from "@/components/motion/command-palette";
import { commandIcon } from "./lib/command-icon";
import { formatCommandShortcut } from "./lib/command-shortcut";
import { ProjectMenuContext } from "./lib/project-menu-context";
import { SETTING_ENTRIES } from "@/features/settings/lib/search-settings";
import { settingsLink } from "@/features/settings/lib/settings-link";
import type { WorkspaceSearchProps } from "./types/workspace-search";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

const SETTINGS_GROUP = "Einstellungen";

export function WorkspaceSearch({ open, onOpenChange }: WorkspaceSearchProps) {
  const actions = useContext(ProjectMenuContext);
  const items = open ? [
    ...actions,
    ...WORKSPACE_SECTIONS.filter((section) => !actions.some((action) => action.id === `panel.${section.selector}`)).map((section) => ({
      id: section.selector, label: section.label, group: "Fenster", onSelect: () => focusWorkspaceSection(section.selector),
    })),
    ...SETTING_ENTRIES.filter(([, setting]) => !actions.some((action) => action.label === setting.title)).map(([id, setting]) => ({
      id: `setting.${id}`, label: setting.title, group: SETTINGS_GROUP, keywords: [setting.keywords ?? ""],
      onSelect: () => { window.location.hash = settingsLink(setting.section, id); },
    })),
  ] : [];
  return <CommandPalette open={open} onOpenChange={onOpenChange} shortcut="shift+p"
    label="Befehlszentrale" placeholder="Befehl suchen …"
    emptyMessage="Keine passenden Befehle gefunden."
    categories={[...new Set(items.map((item) => item.group).filter((group) => group !== undefined))]}
    items={items.map((item) => ({ ...item, icon: commandIcon(item.id, item.group), hint: formatCommandShortcut("hint" in item ? item.hint : undefined) }))} />;
}
