import { useCallback, useState } from "react";
import { defaultMotionOptions } from "../lib/motion-options";
import type { LibraryEntry } from "../types/effect-library";
import type { MotionOptions } from "../types/motion-preset";

export function useMotionOptions() {
  const [changes, setChanges] = useState<Record<string, Partial<MotionOptions>>>({});
  const optionsOf = useCallback((entry: LibraryEntry): MotionOptions | undefined =>
    entry.motion && { ...defaultMotionOptions(entry.motion), ...changes[entry.id] }, [changes]);
  const change = useCallback((entry: LibraryEntry, next: Partial<MotionOptions>) => {
    setChanges((current) => ({ ...current, [entry.id]: { ...current[entry.id], ...next } }));
  }, []);
  return { optionsOf, change };
}
