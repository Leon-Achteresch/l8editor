import type { ExecuteCommand } from "../types/properties";
import type { QueuedCommand } from "../types/queued-command";

const REPLACEABLE_COMMANDS = new Set(["time.set", "layer.select", "keys.select"]);

export function createEditorCommandQueue(run: ExecuteCommand): ExecuteCommand {
  const pending: QueuedCommand[] = [];
  let running = false;
  async function drain() {
    if (running) return;
    running = true;
    try {
      let next = pending.shift();
      while (next) {
        try {
          const result = await run(next.command, next.params);
          for (const listener of next.listeners) listener.resolve(result);
        } catch (cause) {
          for (const listener of next.listeners) listener.reject(cause);
        }
        next = pending.shift();
      }
    } finally {
      running = false;
    }
  }
  return (command, params = {}) => new Promise<boolean>((resolve, reject) => {
    const last = pending.at(-1);
    if (REPLACEABLE_COMMANDS.has(command) && last?.command === command && last.params.comp === params.comp) {
      last.params = params;
      last.listeners.push({ resolve, reject });
    } else pending.push({ command, params, listeners: [{ resolve, reject }] });
    void drain();
  });
}
