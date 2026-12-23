import labels from "./history-labels.json";

const HISTORY_LABELS = new Map<string, string>(Object.entries(labels));

const APPLIED = "Apply ";
const SWITCHED = "Layer Switch (";

export function historyLabel(label: string) {
  const known = HISTORY_LABELS.get(label);
  if (known) return known;
  if (label.startsWith(APPLIED)) return `${label.slice(APPLIED.length)} angewendet`;
  return label.startsWith(SWITCHED) ? "Ebenenschalter geändert" : label;
}
