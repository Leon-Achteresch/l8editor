import type { ExportQueueItems } from "../types/progress";

export const newestExportId = (items: ExportQueueItems) => Math.max(0, ...items.map((item) => item.id));

export function exportsSince(items: ExportQueueItems, since: number | null) {
  return since === null ? [] : items.filter((item) => item.id > since);
}

export function finishedExports(items: ExportQueueItems) {
  return items.flatMap((item) => {
    if (item.status !== "Done" || !item.outputPath) return [];
    return [item.keptOutputs.find((output) => output.wanted === item.outputPath)?.path ?? item.outputPath];
  });
}
