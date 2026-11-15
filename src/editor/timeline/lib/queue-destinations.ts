import type { QueueDestination, QueueOutputSource } from "../types/queue-destination";

export function queueDestinations(items: readonly QueueOutputSource[], selected: readonly number[], folder: string): QueueDestination[] {
  const destination = folder.trim();
  if (!destination || /[\u0000-\u001f]/.test(destination) || !/^(?:\/|[a-z]:[\\/]|\\\\)/i.test(destination)) throw new Error("Wähle einen absoluten Zielordner.");
  const separator = destination.includes("\\") ? "\\" : "/";
  const prefix = destination.replace(/[\\/]+$/, "");
  const ids = new Set(selected);
  if (!ids.size) return [];
  const result = items.filter(item => ids.has(item.id)).map(item => {
    const filename = item.outputPath?.split(/[\\/]/).at(-1);
    if (!filename || filename === "." || filename === "..") throw new Error("Für jede gewählte Ausgabe muss zuerst ein Dateiname feststehen.");
    return { item: item.id, path: prefix + separator + filename };
  });
  if (result.length !== ids.size) throw new Error("Die Renderliste hat sich geändert. Wähle die Aufträge erneut.");
  const normalize = (path: string) => separator === "\\" ? path.replaceAll("/", "\\").toLowerCase() : path;
  const existing = items.flatMap(item => !ids.has(item.id) && item.outputPath ? [normalize(item.outputPath)] : []);
  const targets = result.map(item => normalize(item.path));
  if (new Set(targets).size !== targets.length || targets.some(path => existing.includes(path))) throw new Error("Mehrere Ausgaben würden denselben Zielpfad verwenden.");
  return result;
}
