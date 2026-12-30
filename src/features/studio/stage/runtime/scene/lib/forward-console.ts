const MAX_LINES = 20;
const MAX_LENGTH = 400;

function readable(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  try {
    return JSON.stringify(value, (_key, entry: unknown) => (typeof entry === "number" ? Math.round(entry * 1000) / 1000 : entry)) ?? String(value);
  } catch {
    return String(value);
  }
}

export function forwardConsole(scope: Pick<Console, "log" | "warn" | "error" | "info">, send: (line: string) => void): void {
  const seen = new Set<string>();
  const forward = (prefix: string) => (...parts: unknown[]) => {
    const line = `${prefix}${parts.map(readable).join(" ")}`.slice(0, MAX_LENGTH);
    if (seen.size >= MAX_LINES || seen.has(line)) return;
    seen.add(line);
    send(line);
  };
  scope.log = forward("");
  scope.info = scope.log;
  scope.warn = forward("Warnung: ");
  scope.error = forward("Fehler: ");
}
