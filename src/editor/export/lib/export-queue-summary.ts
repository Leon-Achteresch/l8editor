import type { ExportQueueSummaryProps } from "../types/progress";

const statusLabels = new Map([
  ["Done", "abgeschlossen"], ["Failed", "fehlgeschlagen"], ["Queued", "wartend"],
  ["Unqueued", "pausiert"], ["UserStopped", "abgebrochen"], ["NeedsOutput", "ohne Ausgabeziel"],
]);

export function exportQueueSummary(items: ExportQueueSummaryProps["items"]) {
  const counts = new Map<string, number>();
  const failures = [];
  for (const item of items) {
    const label = statusLabels.get(item.status ?? "") ?? item.statusLabel;
    counts.set(label, (counts.get(label) ?? 0) + 1);
    if (item.status === "Failed") {
      const name = item.compName ?? `Auftrag ${item.id}`;
      failures.push({ id: item.id, text: [name, item.outputPath, item.failure].filter(Boolean).join(" · ") });
    }
  }
  const countsText = Array.from(counts, ([label, count]) => `${count}\u00a0${label}`).join(" · ");
  return { countsText, failures };
}
