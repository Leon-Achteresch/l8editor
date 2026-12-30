import { SCENE_FILE, SceneProblem } from "./scene-problem";

const DEFAULT_FUNCTION = /^([ \t]*)export\s+default\s+((?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\()/m;
const DEFAULT_VALUE = /^([ \t]*)export\s+default\s+/m;
const NAMED_EXPORT = /^([ \t]*)export\s+(?=(?:async\s+function|function|const|let|var|class)\b)/gm;
const IMPORT = /^[ \t]*import\b(?!\s*\()/m;
const NO_ENTRY = "Der Code braucht genau eine Hauptfunktion: export default function scene({ stage, kit, motion }) { … }.";
const NO_IMPORTS = "import gibt es hier nicht. THREE, stage, kit, motion und media kommen als Argument der Szene.";

export const withoutNamedExports = (code: string) => code.replace(NAMED_EXPORT, "$1");

export function importProblem(code: string): SceneProblem | null {
  const imported = IMPORT.exec(code);
  return imported && new SceneProblem(NO_IMPORTS, code.slice(0, imported.index).split("\n").length);
}

export function sceneSource(code: string): string {
  const named = DEFAULT_FUNCTION.exec(code);
  if (!named && !DEFAULT_VALUE.test(code)) throw new SceneProblem(NO_ENTRY);
  const body = named ? code.replace(DEFAULT_FUNCTION, "$1$2") : code.replace(DEFAULT_VALUE, "$1__entry.scene = ");
  const entry = named ? `\n;__entry.scene = ${named[3]};` : "\n;";
  return `(function (__entry, console) { "use strict"; ${body}${entry}\n})\n//# sourceURL=${SCENE_FILE}`;
}
