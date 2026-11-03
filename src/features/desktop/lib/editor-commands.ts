import type { DesktopEditorCommand } from "../types/editor-command";

const FILE_COMMANDS = new Set(["file.open", "file.save", "file.saveAs", "file.import", "edit.undo", "edit.redo"]);
let handler: ((command: string, params: Record<string, unknown>) => void) | null = null;
const pending: DesktopEditorCommand[] = [];

export function dispatchDesktopCommand(command: string, params: Record<string, unknown> = {}) {
  if (!FILE_COMMANDS.has(command)) return false;
  if (handler) handler(command, params);
  else { pending.push({ command, params }); window.location.hash = "/"; }
  return true;
}

export function registerDesktopCommands(callback: NonNullable<typeof handler>) {
  handler = callback;
  for (const next of pending.splice(0)) callback(next.command, next.params);
  return () => { if (handler === callback) handler = null; };
}
