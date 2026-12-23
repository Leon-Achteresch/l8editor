import type { ExecuteCommand } from "../../inspector/types/properties";

export interface HistoryState {
  id: string;
  label: string;
  current: boolean;
  line: boolean;
}

export interface HistoryLists {
  steps: HistoryState[];
  others: HistoryState[];
}

export interface HistoryPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  revision: number;
  busy: boolean;
  disabled: boolean;
  execute: ExecuteCommand;
}

export interface HistoryEntryProps {
  state: HistoryState;
  undone: boolean;
  disabled: boolean;
  onSelect: (state: HistoryState) => void;
}
