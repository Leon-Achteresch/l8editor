import { isWindowsOutputPath, outputFolderPrefix, outputPathInput } from "../../lib/output-path";
import { windowsOutputFilenameError } from "../../lib/windows-output-filename-error";
import type { QueueDestination, QueueOutputSource } from "../types/queue-destination";

export function queueDestinations(items: readonly QueueOutputSource[], selected: readonly number[], folder: string): QueueDestination[] {
  const destination = outputPathInput(folder);
  const windows = isWindowsOutputPath(destination);
  if (/[\u0000-\u001f]/.test(destination) || (!windows && !destination.startsWith("/"))) throw new Error("Wähle einen absoluten Zielordner.");
  const prefix = outputFolderPrefix(destination);
  const ids = new Set(selected);
  if (!ids.size) return [];
  const result = items.filter(item => ids.has(item.id)).map(item => {
    const source = item.outputPath;
    const filename = source?.split(source.startsWith("/") ? "/" : /[\\/]/).at(-1);
    if (!filename || filename === "." || filename === "..") throw new Error("Für jede gewählte Ausgabe muss zuerst ein Dateiname feststehen.");
    const path = prefix + filename;
    const error = windowsOutputFilenameError(path, filename);
    if (error) throw new Error(error);
    return { item: item.id, path };
  });
  if (result.length !== ids.size) throw new Error("Die Renderliste hat sich geändert. Wähle die Aufträge erneut.");
  const normalize = (path: string) => windows ? path.replaceAll("/", "\\").toLowerCase() : path;
  const occupied = new Set<string>();
  for (const item of items) {
    if (!ids.has(item.id) && item.outputPath) occupied.add(normalize(item.outputPath));
    for (const output of item.extraOutputs ?? []) {
      if (output.outputPath) occupied.add(normalize(output.outputPath));
    }
  }
  for (const { path } of result) {
    const target = normalize(path);
    if (occupied.has(target)) throw new Error("Mehrere Ausgaben würden denselben Zielpfad verwenden.");
    occupied.add(target);
  }
  return result;
}
