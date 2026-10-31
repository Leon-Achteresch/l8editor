const FILE_COMMANDS = new Set(["file.open", "file.save", "file.saveAs", "file.import"]);
let handler: ((command: string, params: Record<string, unknown>) => void) | null = null;
let pending: { command: string; params: Record<string, unknown> } | null = null;

export function dispatchDesktopCommand(command: string, params: Record<string, unknown> = {}) {
  if (!FILE_COMMANDS.has(command)) return false;
  if (handler) handler(command, params);
  else { pending = { command, params }; window.location.hash = "/"; }
  return true;
}

export function registerDesktopCommands(callback: NonNullable<typeof handler>) {
  handler = callback;
  if (pending) { const next = pending; pending = null; callback(next.command, next.params); }
  return () => { if (handler === callback) handler = null; };
}
