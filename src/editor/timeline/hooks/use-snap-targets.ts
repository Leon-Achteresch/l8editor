import { useCallback, useLayoutEffect, useRef } from "react";
import { useEditorSettings } from "@/stores/editor-settings-store";
import type { TimelineProps } from "../types/timeline";

export function useSnapTargets(comp: TimelineProps["comp"], time: number) {
  const latest = useRef({ comp, time });
  useLayoutEffect(() => { latest.current = { comp, time }; });
  return useCallback((dragged: number[], withGroups = true) => {
    const { comp: current, time: playhead } = latest.current;
    if (!current || !useEditorSettings.getState().timeline.snapping) return [];
    const moving = new Set(dragged);
    if (withGroups) for (const group of current.clipGroups ?? []) if (group.some((id) => moving.has(id))) group.forEach((id) => moving.add(id));
    return [0, current.duration, playhead, ...(current.workArea ?? []), ...(current.markers ?? []).map((marker) => marker.time),
      ...current.layers.filter((other) => !moving.has(other.id)).flatMap((other) => [other.in, other.out])];
  }, []);
}
