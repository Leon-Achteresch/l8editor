import { useContext, useEffect, useState } from "react";
import { TimelineViewContext } from "../lib/timeline-view-context";
import type { TimelineViewState } from "../types/view-state";

export function useTimelineViewState<K extends keyof TimelineViewState>(comp: number | undefined, field: K, initial: TimelineViewState[K]) {
  const states = useContext(TimelineViewContext);
  const [value, setValue] = useState<TimelineViewState[K]>(() => (comp === undefined ? undefined : states?.get(comp)?.[field]) ?? initial);
  useEffect(() => {
    if (!states || comp === undefined) return;
    const entry = states.get(comp) ?? {};
    entry[field] = value;
    states.set(comp, entry);
  }, [states, comp, field, value]);
  return [value, setValue] as const;
}
