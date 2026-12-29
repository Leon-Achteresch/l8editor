import freeCommands from "../../../../src-tauri/src/agent_free_commands.txt?raw";
import type { AiConfirmDetails } from "../types/ai-confirm-details";
import { commandSteps, unpacked } from "./tool-labels";

const BEYOND_PROJECT = "Kann über das Projekt hinausgehen: Dateien und Angaben auf deinem Rechner lesen, Dateien schreiben oder laden, das Projekt ersetzen oder ein Skript ausführen.";
const EFFECTS: readonly (readonly [RegExp, string])[] = [
  [/^(open_project|app\.quit|file\.(newProject|open|openRecent|openDemoProject|newFromTemplate|close|closeProject|revert))$/, "Schließt das offene Projekt. Nicht Gespeichertes kann verloren gehen."],
  [/^(run_script|script\.run|file\.(runScript|executeFile|installScript|installScriptUIPanel|runStartupScripts|runShutdownScripts))$/, "Führt ein Skript oder Programm auf deinem Rechner aus."],
  [/^(save_project|render_frame|render_preview|renderQueue\.(export|render)|comp\.saveFrameAs\w*|file\.(save|saveAs|saveCopy|saveCopyAsXml|incrementAndSave|collectFiles|exportLottie|exportTimeline)|shortcuts\.export|templates\.(create|saveAs))$/, "Speichert auf deinem Rechner. Vorhandene Dateien können dabei ersetzt werden."],
  [/^export_video$/, "Schreibt das Video in den Ordner „Export“ neben dem Projekt. Vorhandene Dateien bleiben."],
  [/^save_style$/, "Speichert den Look als Stil in l8editor. Dein Projekt bleibt, wie es ist."],
  [/^(mediaBrowser\.(list|go|fileInfo|import)|item\.metadata|text\.importSrt|file\.(import|importMultiple|importProject|importLottie|importTimeline))$/, "Liest Dateien oder Ordner auf deinem Rechner."],
  [/^(prefs|shortcuts|window|templates)\./, "Liest oder ändert Einstellungen von l8editor."],
  [/^edit\.purgeUndo$/, "Löscht den Verlauf. „Rückgängig“ geht danach nicht mehr."],
  [/\.model\.(download|install)$/, "Lädt ein Modell auf deinen Rechner."],
];
const WRITES_BESIDE_SOURCE = "layer.create";
const FREE = new Set(freeCommands.split(/\s+/).filter((id) => id && id !== WRITES_BESIDE_SOURCE));
const FULL_PATH = /^\s*([a-z]:|[\\/~]|file:)/i;

function pathsIn(value: unknown): string[] {
  const content = typeof value === "string" && /^\s*[[{]/.test(value) ? unpacked(value) : value;
  if (typeof content === "string") return FULL_PATH.test(content) ? [content] : [];
  return content && typeof content === "object" ? Object.values(content).flatMap(pathsIn) : [];
}

export function confirmDetails(tool: string, args: unknown): AiConfirmDetails {
  const commands = commandSteps(args);
  const steps = commands.length ? commands : [{ id: tool, params: args }];
  const effectsOf = (id: string) => EFFECTS.filter(([command]) => command.test(id)).map(([, effect]) => effect);
  const known = [...new Set(steps.flatMap((step) => effectsOf(step.id)))];
  const explained = (id: string) => effectsOf(id).length > 0;
  const unclear = !steps.some((step) => explained(step.id)) || steps.some(({ id, params }) => !explained(id) && (!FREE.has(id) || pathsIn(params).length > 0));
  return { effects: unclear ? [...known, BEYOND_PROJECT] : known, paths: [...new Set(pathsIn(args))], unclear };
}
