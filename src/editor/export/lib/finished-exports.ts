import type { ExportProgressProps } from "../types/progress";

export function finishedExports(items: ExportProgressProps["queue"]["items"]) {
  return items.flatMap((item) => {
    if (item.status !== "Done" || !item.outputPath) return [];
    return [item.keptOutputs.find((output) => output.wanted === item.outputPath)?.path ?? item.outputPath];
  });
}
