import { Diamond } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { timelinePercent } from "../timeline/lib/timeline-scale";
import type { KeyframeMarkerProps } from "./types/keyframe-marker";
import "./keyframe-marker.css";

export function KeyframeMarker({ property, time, duration, tooltip, selected, disabled, onSelect }: KeyframeMarkerProps) {
  return <IconButton className="keyframe-marker" size="icon-xs" icon={<Diamond size={10} fill="currentColor" />} title={`${property} Keyframe bei ${time.toFixed(3)} Sekunden`} tooltip={tooltip}
    aria-pressed={selected} disabled={disabled} style={{ left: `${Math.min(100, Math.max(0, timelinePercent(time, duration)))}%` }}
    onClick={(event) => onSelect(event.shiftKey || event.metaKey || event.ctrlKey)} />;
}
