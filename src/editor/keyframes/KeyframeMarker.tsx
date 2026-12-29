import type { CSSProperties } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { timelinePercent } from "../timeline/lib/timeline-scale";
import { KeyframeGlyph } from "./KeyframeGlyph";
import { useKeyframeDrag } from "./hooks/use-keyframe-drag";
import type { KeyframeMarkerProps } from "./types/keyframe-marker";
import "./keyframe-marker.css";

export function KeyframeMarker({ property, time, duration, incoming, outgoing, tooltip, selected, disabled, drag, onSelect, onJump }: KeyframeMarkerProps) {
  const gesture = useKeyframeDrag(drag);
  const position: CSSProperties & Record<"--key-time", string> = { "--key-time": `${Math.min(100, Math.max(0, timelinePercent(time, duration)))}%` };
  return <IconButton className="keyframe-marker" size="icon-xs" icon={<KeyframeGlyph incoming={incoming} outgoing={outgoing} />} title={`${property} Keyframe bei ${time.toFixed(3)} Sekunden`} tooltip={tooltip}
    aria-pressed={selected} disabled={disabled} style={position} data-key={drag && JSON.stringify({ layer: drag.layer, prop: drag.prop, time: drag.keyTime })}
    onPointerDown={gesture.begin} onPointerMove={gesture.move} onPointerUp={(event) => { void gesture.end(event); }} onPointerCancel={gesture.cancel} onLostPointerCapture={gesture.cancel}
    onClick={(event) => {
      if (event.detail > 1 || (event.detail > 0 && gesture.moved.current)) return;
      onSelect(event.shiftKey || event.metaKey || event.ctrlKey);
    }} onDoubleClick={() => { if (!gesture.moved.current) onJump(); }} />;
}
