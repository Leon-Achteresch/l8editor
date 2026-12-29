import { useEffect, useEffectEvent, useRef } from "react";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { MAX_ZOOM, MIN_ZOOM } from "../lib/zoom-range";
import type { TimelineZoomProps } from "../types/zoom";

const ZOOM_STEP_DELTA = 60;

export function useTimelineWheel({ zoom, onZoom }: TimelineZoomProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pending = useRef(0);
  const scroll = useEffectEvent((event: WheelEvent) => {
    const area = scroller.current;
    if (!area) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      pending.current += event.deltaY;
      if (Math.abs(pending.current) < ZOOM_STEP_DELTA) return;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom - Math.sign(pending.current)));
      pending.current = 0;
      if (next !== zoom) onZoom(next);
      return;
    }
    if (useEditorSettings.getState().timeline.wheel !== "horizontal" || event.deltaX || area.scrollWidth <= area.clientWidth) return;
    event.preventDefault();
    if (event.shiftKey) area.scrollTop += event.deltaY;
    else area.scrollLeft += event.deltaY;
  });
  useEffect(() => {
    const area = scroller.current;
    const listen = (event: WheelEvent) => scroll(event);
    area?.addEventListener("wheel", listen, { passive: false });
    return () => area?.removeEventListener("wheel", listen);
  }, []);
  return scroller;
}
