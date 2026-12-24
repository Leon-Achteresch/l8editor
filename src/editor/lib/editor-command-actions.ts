import { asksForName, HIDDEN_COMMANDS, needsParameters, OTHER_WINDOWS, unsupportedFrontendCommand } from "./frontend-command-support";
import { isFileDialogCommand } from "@/features/desktop/lib/file-dialogs";
import { commandReason } from "./clip-error-texts";
import { EDITOR_COMMAND_LABELS } from "./editor-command-labels";
import { EDITOR_COMMAND_SEARCH_WORDS } from "./editor-command-search-words";
import { EDITOR_MENUS } from "./editor-menus";
import type { EngineCommand } from "../types/editor";
import type { ShortcutBinding } from "../shortcuts/types/shortcuts";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";

const COMMAND_GROUPS: Record<string, string> = {
  file: "Datei", edit: "Bearbeiten", comp: "Komposition", renderQueue: "Komposition", variants: "Komposition",
  clip: "Clip", audio: "Ton", color: "Effekt", layer: "Ebene", text: "Ebene", markers: "Komposition", effect: "Effekt", keys: "Animation", view: "Ansicht", app: "Hilfe",
};

const MENU_LABELS = new Map<string, string>();
for (const menu of EDITOR_MENUS) for (const id of menu.commands) {
  if (!MENU_LABELS.has(id)) MENU_LABELS.set(id, menu.label);
}

function isOffered({ id, menu, params }: EngineCommand) {
  if (HIDDEN_COMMANDS.has(id) || OTHER_WINDOWS.test(id)) return false;
  return id in EDITOR_COMMAND_LABELS || (menu?.length !== 0 && (!needsParameters(params) || asksForName(params) || isFileDialogCommand(id)));
}

export function editorCommandActions(commands: EngineCommand[], bindings: ShortcutBinding[], busy: boolean, onCommand: (command: EngineCommand) => void): ProjectMenuAction[] {
  const bindingsByCommand = new Map<string, ShortcutBinding>();
  for (const binding of bindings) {
    if (!bindingsByCommand.has(binding.command)) bindingsByCommand.set(binding.command, binding);
  }
  return commands.filter(isOffered).map((command) => {
    const menuGroup = MENU_LABELS.get(command.id);
    const binding = bindingsByCommand.get(command.id);
    const unsupported = unsupportedFrontendCommand(command.id);
    return {
      id: command.id, label: EDITOR_COMMAND_LABELS[command.id] ?? command.label, group: menuGroup ?? COMMAND_GROUPS[command.id.split(".")[0]] ?? "Weitere",
      menuGroup, hint: binding?.keys.join(" / "), keywords: [command.id, command.label, ...(EDITOR_COMMAND_SEARCH_WORDS[command.id] ?? []), ...(binding?.keys ?? [])],
      disabled: busy || !command.enabled || unsupported, reason: unsupported ? "Noch nicht verfügbar" : busy ? "Während der Wiedergabe oder Verarbeitung nicht verfügbar" : commandReason(command.why),
      onSelect: () => { if (!busy && command.enabled && !unsupported) onCommand(command); },
    };
  });
}
