import { useRef } from "react";
import type { PausedWhileHiddenProps } from "./types/paused-while-hidden";

export function PausedWhileHidden({ active, children }: PausedWhileHiddenProps) {
  const shown = useRef(children);
  if (active) shown.current = children;
  return shown.current;
}
