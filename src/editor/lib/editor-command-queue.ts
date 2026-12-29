import type { ExecuteCommand } from "../inspector/types/properties";
import type { EditorCommandQueue, QueuedCommand } from "../types/queued-command";

const REPLACEABLE_COMMANDS = new Set(["time.set", "layer.select", "keys.select", "project.summary"]);

export function createEditorCommandQueue(run: ExecuteCommand, getGeneration = () => 0): EditorCommandQueue {
  const pending: QueuedCommand[] = [];
  const idle: (() => void)[] = [];
  let running = false;
  async function drain() {
    if (running) return;
    running = true;
    try {
      let next = pending.shift();
      while (next) {
        try {
          const result = next.generation === getGeneration() && await run(next.command, next.params);
          for (const listener of next.listeners) listener.resolve(result);
        } catch (cause) {
          for (const listener of next.listeners) listener.reject(cause);
        }
        next = pending.shift();
      }
    } finally {
      running = false;
      for (const resolve of idle.splice(0)) resolve();
    }
  }
  const execute: ExecuteCommand = (command, params = {}) => new Promise<boolean>((resolve, reject) => {
    const generation = getGeneration();
    const last = pending.at(-1);
    if (REPLACEABLE_COMMANDS.has(command) && last?.command === command && last.params.comp === params.comp && last.generation === generation) {
      last.params = params;
      last.listeners.push({ resolve, reject });
    } else pending.push({ command, params, generation, listeners: [{ resolve, reject }] });
    void drain();
  });
  return Object.assign(execute, { whenIdle: () => running ? new Promise<void>((resolve) => { idle.push(resolve); }) : Promise.resolve() });
}
