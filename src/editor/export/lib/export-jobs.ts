import { exportFileName } from "./export-settings";
import type { ExportCompositionChoice } from "../types/export";

export function extraExports(choices: ExportCompositionChoice[], chosen: number[]) {
  return choices.filter((choice) => chosen.includes(choice.id)).map((choice) => ({ id: choice.id, name: exportFileName(choice.name) }));
}

export function sameNameProblem(name: string, extras: ExportCompositionChoice[]) {
  const names = [name.trim(), ...extras.map((extra) => extra.name)].map((item) => item.toLowerCase());
  const double = names.find((item, index) => names.indexOf(item) !== index);
  return double === undefined ? undefined : `Zwei Dateien würden „${double}“ heißen. Benenne eine Komposition um.`;
}
