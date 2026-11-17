import { useState } from "react";
import { queueDestinations } from "../lib/queue-destinations";
import type { QueueDestination, QueueOutputSource } from "../types/queue-destination";

export function useQueueDestinations(items: readonly QueueOutputSource[], apply: (outputs: readonly QueueDestination[]) => Promise<boolean>) {
  const [folder, setFolder] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  let preview: QueueDestination[] = [];
  let error: string | null = null;
  try {
    if (selected.length && folder.trim()) preview = queueDestinations(items, selected, folder);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Ausgabeziele konnten nicht vorbereitet werden.";
  }
  return {
    folder, setFolder, selected, preview, error,
    clearSelection: () => setSelected([]),
    toggle: (id: number, checked: boolean) => setSelected(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id)),
    submit: async () => {
      if (preview.length && await apply(preview)) setSelected([]);
    },
  };
}
