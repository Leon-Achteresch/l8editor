import type { ExportProgressProps } from "../types/progress";

function remainingTime(seconds: number) {
  const rounded = Math.ceil(seconds);
  const minutes = Math.floor(rounded / 60);
  if (minutes >= 60) {
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
  }
  if (!minutes) return `${rounded} s`;
  const rest = rounded % 60;
  return `${minutes} min${rest ? ` ${rest} s` : ""}`;
}

export function exportProgressDetails({ items, progress }: ExportProgressProps["queue"]) {
  const { current, items_done: completed, items_total: count } = progress ?? {};
  const item = current == null ? undefined : items.find(item => item.id === current);
  const title = current != null && count !== undefined && count > 1 && completed !== undefined && completed < count
    ? `Auftrag ${completed + 1} von ${count}` : "Export läuft";
  const total = progress?.total ?? 0;
  const done = Math.min(total, Math.max(0, progress?.done ?? 0));
  const fraction = total > 0 ? done / total : undefined;
  const remaining = progress?.remaining;
  return {
    fraction,
    heading: [title, item?.compName, fraction !== undefined && `${Math.round(fraction * 100)} %`].filter(Boolean).join(" · "),
    details: [
      total > 0 && `${done} / ${total} Ausgabeframes`,
      done > 0 && done < total && remaining != null && remaining > 0 && `noch ca. ${remainingTime(remaining)}`,
    ].filter(Boolean).join(" · "),
  };
}
