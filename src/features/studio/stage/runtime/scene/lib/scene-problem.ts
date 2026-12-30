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

export function describeProblem(error: unknown): { message: string; line?: number } {
  if (!(error instanceof Error)) return { message: String(error) || "Die Szene ist ohne Meldung abgebrochen." };
  const line = error instanceof SceneProblem && error.line !== undefined ? error.line : sceneLine(error.stack);
  const kind = error.name === "Error" || error.name === "SceneProblem" ? "" : `${error.name}: `;
  const message = `${kind}${error.message}`;
  return line === undefined ? { message } : { message, line };
}
