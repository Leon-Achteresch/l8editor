import { useRef } from "react";
import type { PausedWhileHiddenProps } from "./types/paused-while-hidden";

export function PausedWhileHidden({ active, children }: PausedWhileHiddenProps) {
  const shown = useRef(children);
  const wasActive = useRef(active);
  if (active || wasActive.current) shown.current = children;
  wasActive.current = active;
  return shown.current;
}
