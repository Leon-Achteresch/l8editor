import type { SceneConsole } from "../types/scene-console";
import type { SceneFunction } from "../types/scene-function";
import { SCENE_FILE, SceneProblem } from "./scene-problem";
import { importProblem, sceneSource, withoutNamedExports } from "./scene-source";

const NOT_A_FUNCTION = "export default muss eine Funktion sein: export default function scene({ stage, kit, motion }) { … }.";
const LOCATE_TIMEOUT_MS = 1_000;
const ABOUT_IMPORT = /\bimport\b/;
const OPEN_END = /unexpected (?:end|eof)|not closed|unterminated/i;

const evaluate: (source: string) => unknown = globalThis.eval;

function syntaxErrorLine(source: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const finish = (line?: number) => {
      window.removeEventListener("error", listen);
      clearTimeout(timer);
      resolve(line);
    };
    const listen = (event: ErrorEvent) => {
      event.preventDefault();
      finish(event.filename.endsWith(SCENE_FILE) || event.lineno > 1 ? event.lineno : undefined);
    };
    const timer = setTimeout(finish, LOCATE_TIMEOUT_MS);
    window.addEventListener("error", listen);
    queueMicrotask(() => evaluate(source));
  });
}

function brokenLine(source: string): number | undefined {
  const lines = source.split("\n");
  const breaks = (count: number) => {
    try { evaluate(lines.slice(0, count).join("\n")); return false; }
    catch (error) { return error instanceof SyntaxError && !OPEN_END.test(error.message); }
  };
  if (!breaks(lines.length)) return undefined;
  let [fine, broken] = [0, lines.length];
  while (broken - fine > 1) {
    const middle = (fine + broken) >> 1;
    if (breaks(middle)) broken = middle;
    else fine = middle;
  }
  return broken;
}

export async function compileScene(code: string, console: SceneConsole): Promise<SceneFunction> {
  const source = sceneSource(code);
  let factory: (entry: { scene?: unknown }, console: SceneConsole) => void;
  try {
    factory = evaluate(source) as typeof factory;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    const plain = withoutNamedExports(code);
    if (plain !== code) return compileScene(plain, console);
    const imported = ABOUT_IMPORT.test(error.message) ? importProblem(code) : null;
    if (imported) throw imported;
    throw new SceneProblem(`Der Code ist kein gültiges JavaScript: ${error.message}`, await syntaxErrorLine(source) ?? brokenLine(source));
  }
  const entry: { scene?: unknown } = {};
  factory(entry, console);
  if (typeof entry.scene !== "function") throw new SceneProblem(NOT_A_FUNCTION);
  return entry.scene as SceneFunction;
}
