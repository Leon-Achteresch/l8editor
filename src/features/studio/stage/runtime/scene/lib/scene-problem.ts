export const SCENE_FILE = "scene.js";

const SCENE_LINE = /scene\.js:(\d+)(?::\d+)?/;

export class SceneProblem extends Error {
  readonly line?: number;

  constructor(message: string, line?: number) {
    super(message);
    this.name = "SceneProblem";
    this.line = line;
  }
}

export function sceneLine(stack: string | undefined): number | undefined {
  const found = SCENE_LINE.exec(stack ?? "");
  return found ? Number(found[1]) : undefined;
}

const RUNTIME_LINES = 100_000;
const FROM_A_FILE = /^[^\n]*:\d+:\d+(?:\n|$)/;
const NAMED = [/kennt "([\w$]+)" nicht/, /^(?:Error: )?([\w$]+\.[\w$.]+) gibt es nicht/, /^<(\w+)> geht in /];

function ownLine(error: Error): number | undefined {
  const { line } = error as { line?: unknown };
  return typeof line === "number" && line < RUNTIME_LINES && !FROM_A_FILE.test(error.stack ?? "") ? line : undefined;
}

function namedLine(message: string, code: string): number | undefined {
  const name = NAMED.map((pattern) => pattern.exec(message)?.[1]).find(Boolean);
  if (!name) return undefined;
  const word = new RegExp(`(?<![\\w$.])${name.replace(/[.$]/g, "\\$&")}(?![\\w$])`);
  const found = code.split("\n").flatMap((text, index) => (word.test(text) ? [index + 1] : []));
  return found.length === 1 ? found[0] : undefined;
}

export function describeProblem(error: unknown, code = ""): { message: string; line?: number } {
  if (!(error instanceof Error)) return { message: String(error) || "Die Szene ist ohne Meldung abgebrochen." };
  const line = error instanceof SceneProblem && error.line !== undefined ? error.line : sceneLine(error.stack) ?? ownLine(error) ?? namedLine(error.message, code);
  const kind = error.name === "Error" || error.name === "SceneProblem" ? "" : `${error.name}: `;
  const message = `${kind}${error.message}`;
  return line === undefined ? { message } : { message, line };
}
