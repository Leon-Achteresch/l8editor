import { EDITOR_COMMAND_LABELS } from "./editor-command-labels";
import { EDITOR_MENUS } from "./editor-menus";
import type { EngineCommand } from "../types/editor";
import type { ShortcutBinding } from "../types/shortcuts";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";

const COMMAND_GROUPS: Record<string, string> = {
  file: "Datei", edit: "Bearbeiten", comp: "Komposition", renderQueue: "Komposition",
  layer: "Ebene", effect: "Effekt", keys: "Animation", view: "Ansicht", app: "Hilfe",
};

const MENU_LABELS = new Map<string, string>();
for (const menu of EDITOR_MENUS) for (const id of menu.commands) {
  if (!MENU_LABELS.has(id)) MENU_LABELS.set(id, menu.label);
}

export function editorCommandActions(commands: EngineCommand[], bindings: ShortcutBinding[], busy: boolean, onCommand: (command: EngineCommand) => void): ProjectMenuAction[] {
  const bindingsByCommand = new Map<string, ShortcutBinding>();
  for (const binding of bindings) {
    if (!bindingsByCommand.has(binding.command)) bindingsByCommand.set(binding.command, binding);
  }
  return commands.map((command) => {
    const menuGroup = MENU_LABELS.get(command.id);
    const binding = bindingsByCommand.get(command.id);
    return {
      id: command.id, label: EDITOR_COMMAND_LABELS[command.id] ?? command.label, group: menuGroup ?? COMMAND_GROUPS[command.id.split(".")[0]] ?? "Weitere",
      menuGroup, hint: binding?.keys.join(" / "), keywords: [command.id, command.label, ...(binding?.keys ?? [])],
      disabled: busy || !command.enabled, reason: busy ? "Während der Wiedergabe oder Verarbeitung nicht verfügbar" : command.why ?? undefined,
      onSelect: () => { if (!busy && command.enabled) onCommand(command); },
    };
  });
}
