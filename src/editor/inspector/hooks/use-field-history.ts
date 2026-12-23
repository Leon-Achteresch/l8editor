import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { historyCommand } from "../lib/history-key";
import type { ExecuteCommand } from "../types/properties";

export function useFieldHistory(execute: ExecuteCommand) {
  const undone = useRef(false);
  const typed = () => { undone.current = false; };
  const stepHistory = (event: KeyboardEvent, clean: boolean) => {
    const command = historyCommand(event);
    const inside = event.target instanceof Node && event.currentTarget.contains(event.target);
    if (!command || !clean || !inside || (command === "edit.redo" && !undone.current)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    undone.current = true;
    void execute(command);
  };
  return { typed, stepHistory };
}
