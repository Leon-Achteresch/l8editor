import { CommandPalette } from "@/components/motion/command-palette";
import type { WorkspaceSearchProps } from "./types/workspace-search";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

export function WorkspaceSearch({ open, onOpenChange }: WorkspaceSearchProps) {
  return <CommandPalette
    open={open}
    onOpenChange={onOpenChange}
    placeholder="Arbeitsbereich durchsuchen …"
    emptyMessage="Keine passenden Bereiche gefunden."
    items={[...WORKSPACE_SECTIONS.map((section) => ({
      id: section.selector,
      label: section.label,
      group: "Arbeitsbereiche",
      onSelect: () => focusWorkspaceSection(section.selector),
    })), { id: "app.updates", label: "App & Updates", group: "Einstellungen", onSelect: () => { window.location.hash = "/settings/desktop"; } }]}
  />;
}
