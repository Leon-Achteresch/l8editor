import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { layerLabelColor } from "../timeline/lib/layer-label";
import { timelineTimecode } from "../timeline/lib/timeline-timecode";
import type { MarkerRowProps } from "./types/markers";

export function MarkerRow({ marker, frameRate, disabled, onJump }: MarkerRowProps) {
  const style: CSSProperties & Record<"--marker-color", string> = { "--marker-color": layerLabelColor(marker.label, "") };
  return <li><Button variant="ghost" size="sm" className="marker-row" style={style} disabled={disabled} onClick={() => onJump(marker)}>
    <i aria-hidden="true" /><span>{marker.comment || "Ohne Namen"}</span><time>{timelineTimecode(marker.time, frameRate)}</time>
  </Button></li>;
}
