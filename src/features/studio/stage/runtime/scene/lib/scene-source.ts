import { SCENE_FILE, SceneProblem } from "./scene-problem";

const DEFAULT_FUNCTION = /^([ \t]*)export\s+default\s+((?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\()/m;
const DEFAULT_VALUE = /^([ \t]*)export\s+default\s+/m;
const NAMED_EXPORT = /^([ \t]*)export\s+(?=(?:async\s+function|function|const|let|var|class)\b)/gm;
const IMPORT = /^[ \t]*import\b(?!\s*\()/m;
const NO_ENTRY = "Der Code braucht genau eine Hauptfunktion: export default function scene({ stage, kit, motion }) { … }.";
const NO_IMPORTS = "import gibt es hier nicht. THREE, stage, kit, motion und media kommen als Argument der Szene.";

const lineOf = (code: string, index: number) => code.slice(0, index).split("\n").length;

export function sceneSource(code: string): string {
  const imported = IMPORT.exec(code);
  if (imported) throw new SceneProblem(NO_IMPORTS, lineOf(code, imported.index + imported[0].search(/\S/)));
  const named = DEFAULT_FUNCTION.exec(code);
  if (!named && !DEFAULT_VALUE.test(code)) throw new SceneProblem(NO_ENTRY);
  const body = (named ? code.replace(DEFAULT_FUNCTION, "$1$2") : code.replace(DEFAULT_VALUE, "$1__entry.scene = ")).replace(NAMED_EXPORT, "$1");
  const entry = named ? `\n;__entry.scene = ${named[3]};` : "\n;";
  return `(function (__entry) { "use strict"; ${body}${entry}\n})\n//# sourceURL=${SCENE_FILE}`;
}
