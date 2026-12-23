import labels from "./history-labels.json";

const HISTORY_LABELS = new Map<string, string>(Object.entries(labels));

export function historyLabel(label: string) {
  return HISTORY_LABELS.get(label) ?? label;
}
