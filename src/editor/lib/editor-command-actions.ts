import { EDITOR_COMMAND_LABELS } from "./editor-command-labels";
import { EDITOR_MENUS } from "./editor-menus";
import type { EngineCommand } from "../types/editor";
import type { ShortcutBinding } from "../types/shortcuts";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";

const COMMAND_GROUPS: Record<string, string> = {
  file: "Datei", edit: "Bearbeiten", comp: "Komposition", renderQueue: "Komposition",
  layer: "Ebene", effect: "Effekt", keys: "Animation", view: "Ansicht", app: "Hilfe",
};

export function editorCommandActions(commands: EngineCommand[], bindings: ShortcutBinding[], busy: boolean, onCommand: (command: EngineCommand) => void): ProjectMenuAction[] {
  return commands.map((command) => {
    const menu = EDITOR_MENUS.find((item) => item.commands.some((id) => id === command.id));
    const binding = bindings.find((item) => item.command === command.id);
    return {
      id: command.id, label: EDITOR_COMMAND_LABELS[command.id] ?? command.label, group: menu?.label ?? COMMAND_GROUPS[command.id.split(".")[0]] ?? "Weitere",
      menuGroup: menu?.label, hint: binding?.keys.join(" / "), keywords: [command.id, command.label, ...(binding?.keys ?? [])],
      disabled: busy || !command.enabled, reason: busy ? "Während der Wiedergabe oder Verarbeitung nicht verfügbar" : command.why ?? undefined,
      onSelect: () => { if (!busy && command.enabled) onCommand(command); },
    };
  });
}
