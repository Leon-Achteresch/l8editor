import { VIEWER_SHORTCUT_COMMANDS } from "../viewer/lib/viewer-shortcut-event";

const APP_COMMANDS = new Set(["app.commandPalette", "app.keyboardShortcuts", "app.find", "app.settings"]);

export function unsupportedFrontendCommand(command: string) {
  if (command.startsWith("view.")) return !VIEWER_SHORTCUT_COMMANDS.has(command);
  if (command.startsWith("app.")) return !APP_COMMANDS.has(command);
  return command === "comp.miniFlowchart";
}
