import { useMemo, useState } from "react";
import { queueDestinations } from "../lib/queue-destinations";
import type { QueueDestination, QueueOutputSource } from "../types/queue-destination";

export function useQueueDestinations(items: readonly QueueOutputSource[], apply: (outputs: readonly QueueDestination[]) => Promise<boolean>) {
  const [folder, setFolder] = useState("");
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(() => new Set());
  const selected = useMemo(() => [...selectedIds], [selectedIds]);
  const selectedCount = items.reduce((count, item) => count + Number(selectedIds.has(item.id)), 0);
  const allSelected = items.length > 0 && selectedCount === items.length;
  const clearSelection = () => setSelectedIds(new Set());
  let preview: QueueDestination[] = [];
  let error: string | null = null;
  try {
    if (selected.length && folder.trim()) preview = queueDestinations(items, selected, folder);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Ausgabeziele konnten nicht vorbereitet werden.";
  }
  return {
    folder, setFolder, selected, preview, error,
    selectedIds, allSelected, partiallySelected: selectedCount > 0 && !allSelected,
    clearSelection,
    toggleAll: (checked: boolean) => setSelectedIds(new Set(checked ? items.map(item => item.id) : [])),
    toggle: (id: number, checked: boolean) => setSelectedIds(current => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    }),
    submit: async () => {
      if (preview.length && await apply(preview)) clearSelection();
    },
  };
}
