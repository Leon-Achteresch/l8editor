import { useState } from "react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { layerLabelColor } from "../timeline/lib/layer-label";
import { timelinePercent } from "../timeline/lib/timeline-scale";
import { timelineTimecode } from "../timeline/lib/timeline-timecode";
import { MarkerForm } from "./MarkerForm";
import type { TimelineMarkerProps } from "./types/markers";

export function TimelineMarker({ marker, crowded, duration, frameRate, comp, busy, execute }: TimelineMarkerProps) {
  const [open, setOpen] = useState(false);
  const name = marker.comment || "Marker";
  const style: CSSProperties & Record<"--marker-color", string> = {
    left: `${timelinePercent(marker.time, duration)}%`, width: marker.duration ? `${timelinePercent(marker.duration, duration)}%` : undefined, "--marker-color": layerLabelColor(marker.label, ""),
  };
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverAnchor asChild>
      <Button variant="ghost" className="timeline-marker" style={style} title={`${name} · ${timelineTimecode(marker.time, frameRate)}`} aria-label={`${name}, ${timelineTimecode(marker.time, frameRate)}`} aria-haspopup="dialog" aria-expanded={open}
        onClick={(event) => { if (event.detail > 1) return; void execute("time.set", { comp, time: marker.time }); }} onDoubleClick={() => setOpen(true)}
        onContextMenu={(event) => { event.preventDefault(); setOpen(true); }}
        onKeyDown={(event) => { if (event.key === "F2") { event.preventDefault(); setOpen(true); } }}>
        <i aria-hidden="true" />{marker.comment && !crowded && <span>{marker.comment}</span>}
      </Button>
    </PopoverAnchor>
    <PopoverContent align="start" collisionPadding={12} aria-label="Marker bearbeiten"><MarkerForm key={`${marker.index}:${marker.comment}:${marker.label}`} marker={marker} comp={comp} busy={busy} execute={execute} onClose={() => setOpen(false)} /></PopoverContent>
  </Popover>;
}
