import type { KeyboardEvent } from "react";

export function historyCommand(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "edit.redo" : "edit.undo";
  return key === "y" && !event.shiftKey ? "edit.redo" : null;
}
