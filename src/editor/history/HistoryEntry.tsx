import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { historyLabel } from "./lib/history-label";
import type { HistoryEntryProps } from "./types/history";

export function HistoryEntry({ state, undone, disabled, onSelect }: HistoryEntryProps) {
  return <li>
    <Button variant="ghost" size="sm" className="history-entry" data-undone={undone} aria-current={state.current ? "step" : undefined} disabled={disabled} onClick={() => onSelect(state)}>
      <span className="history-entry-mark" aria-hidden="true">{state.current && <Check size={12} />}</span>
      <span>{historyLabel(state.label)}</span>
    </Button>
  </li>;
}
