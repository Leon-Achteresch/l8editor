import type { SceneConsole } from "../types/scene-console";

const MAX_LINES = 20;
const MAX_LENGTH = 400;
const THREE_PREFIX = "THREE.";

function readable(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  try {
    return JSON.stringify(value, (_key, entry: unknown) => (typeof entry === "number" ? Math.round(entry * 1000) / 1000 : entry)) ?? String(value);
  } catch {
    return String(value);
  }
}

export function forwardConsole(scope: SceneConsole, send: (line: string) => void): SceneConsole {
  const seen = new Set<string>();
  const forward = (prefix: string, fromScene: boolean) => (...parts: unknown[]) => {
    const text = parts.map(readable).join(" ");
    if (!fromScene && !text.startsWith(THREE_PREFIX)) return;
    const line = `${prefix}${text}`.slice(0, MAX_LENGTH);
    if (seen.size >= MAX_LINES || seen.has(line)) return;
    seen.add(line);
    send(line);
  };
  const all = (fromScene: boolean) => {
    const log = forward("", fromScene);
    return { log, info: log, warn: forward("Warnung: ", fromScene), error: forward("Fehler: ", fromScene) };
  };
  Object.assign(scope, all(false));
  return Object.assign(Object.create(scope as object) as SceneConsole, all(true));
}
