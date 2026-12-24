import type { KeptOutput } from "../types/kept-output";
import { fileName } from "@/lib/file-name";

export function keptOutputText({ wanted, path }: KeptOutput) {
  return `„${fileName(wanted)}“ wurde nicht ersetzt: Die Datei ist in einem anderen Programm geöffnet oder erst während des Exports entstanden. Neu gespeichert als „${fileName(path)}“.`;
}
