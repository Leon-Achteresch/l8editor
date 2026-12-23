import type { KeyboardEvent } from "react";

export function isUndo(event: KeyboardEvent) {
  return (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z";
}
