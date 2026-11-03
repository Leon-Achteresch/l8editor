import { useEffect, useState } from "react";
import type { Snapshot } from "../../types/editor";
import type { TimelineViewSession } from "../types/view-state";

export function useTimelineViewStates(snapshot: Snapshot | null, generation = 0) {
  const [session, setSession] = useState<TimelineViewSession>(() => ({ generation, states: new Map() }));
  // Save As changes a path, while only a successful project replacement changes generation.
  if (generation !== session.generation) setSession({ generation, states: new Map() });
  const { states } = session;
  const projectItems = snapshot?.project.items;
  const active = snapshot?.comp?.id;
  useEffect(() => {
    if (!projectItems) return;
    const retained = new Set(projectItems.map((item) => item.id));
    if (active !== undefined) retained.add(active);
    for (const comp of states.keys()) if (!retained.has(comp)) states.delete(comp);
  }, [states, projectItems, active]);
  return { states, generation: session.generation };
}
