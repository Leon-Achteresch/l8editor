import { useCallback, useLayoutEffect, useRef } from "react";
import { useEditorSettings } from "@/stores/editor-settings-store";
import type { TimelineProps } from "../types/timeline";

export function useSnapTargets(comp: TimelineProps["comp"], time: number) {
  const latest = useRef({ comp, time });
  useLayoutEffect(() => { latest.current = { comp, time }; });
  return useCallback((layer: number) => {
    const { comp: current, time: playhead } = latest.current;
    if (!current || !useEditorSettings.getState().timeline.snapping) return [];
    return [0, current.duration, playhead, ...(current.workArea ?? []),
      ...current.layers.filter((other) => other.id !== layer).flatMap((other) => [other.in, other.out])];
  }, []);
}
