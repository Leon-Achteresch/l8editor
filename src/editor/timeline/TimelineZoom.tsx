import { ZoomIn, ZoomOut } from "lucide-react";
import { Input } from "@/components/ui/input";
import { IconButton } from "@/components/interaction/IconButton";
import { MAX_ZOOM, MIN_ZOOM } from "./lib/zoom-range";
import type { TimelineZoomProps } from "./types/zoom";

export function TimelineZoom({ zoom, onZoom }: TimelineZoomProps) {
  return <div className="layer-timeline-zoom">
    <IconButton icon={<ZoomOut size={12} />} title="Timeline verkleinern" tooltip="Mehr Zeit in der Timeline anzeigen" disabled={zoom === MIN_ZOOM} onClick={() => onZoom(Math.max(MIN_ZOOM, zoom - 1))} />
    <Input aria-label="Timeline-Zoom" type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={1} value={zoom} onChange={(event) => onZoom(Number(event.target.value))} />
    <IconButton icon={<ZoomIn size={12} />} title="Timeline vergrößern" tooltip="Einzelne Frames genauer bearbeiten" disabled={zoom === MAX_ZOOM} onClick={() => onZoom(Math.min(MAX_ZOOM, zoom + 1))} />
  </div>;
}
