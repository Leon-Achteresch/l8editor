import type { MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { ClipEdges } from "../transitions/ClipEdges";
import { transitionLengths } from "../transitions/lib/transition-target";
import { ClipWaveform } from "../waveform/ClipWaveform";
import { useLayerBar } from "./hooks/use-layer-bar";
import { timelineLayerSelection } from "./lib/timeline-layer-selection";
import { timelinePercent } from "./lib/timeline-scale";
import { trackBounds } from "./lib/track-bounds";
import { TimelineTrimHandles } from "./TimelineTrimHandles";
import type { TimelineTrackClipProps } from "./types/timeline-track";

export function TimelineTrackClip({ clip, clips, duration, frameRate, busy, selectedLayers, execute, cutMode, cut, cutHover, groups, peer, hovered, onHover }: TimelineTrackClipProps) {
  const locked = clip.switches?.locked;
  const bounds = trackBounds(clip, clips);
  const drag = useLayerBar({ layer: clip, duration, frameRate, busy, execute, bounds });
  const from = Math.max(0, drag.start);
  const to = Math.min(duration, drag.endTime);
  const place = { left: `${timelinePercent(from, duration)}%`, width: `${timelinePercent(Math.max(0, to - from), duration)}%` };
  const select = (event: MouseEvent) => void execute("layer.select", { layers: timelineLayerSelection(clips, clip.id, selectedLayers, event, groups), ...(event.altKey && { single: true }) });
  return <>
    <Button className="timeline-track-clip" data-clip={clip.id} data-peer={peer} data-layer-target={clip.id} data-grouped={groups?.some((group) => group.includes(clip.id))} data-clip-type={clip.type} data-transition-clip={clip.id} data-transition-length={to - from} {...transitionLengths(clip)} data-transition-locked={locked} aria-label={clip.name} title={cutMode ? undefined : clip.name} data-cut-hover={cutHover} aria-pressed={selectedLayers.includes(clip.id)} disabled={(!cutMode && busy) || locked} aria-disabled={busy || locked} draggable={!busy && !cutMode && !locked}
      style={place}
      onPointerEnter={(event) => { onHover(clip.id); cut.locate(clip, event); }} onPointerMove={(event) => cut.locate(clip, event)} onPointerLeave={cut.leave}
      onDragStart={(event) => {
        const row = event.currentTarget.parentElement;
        if (!row || busy || cutMode || locked || row.getBoundingClientRect().width <= 0) { event.preventDefault(); return; }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-l8-clip", String(clip.id));
        event.dataTransfer.setData("application/x-l8-offset", String((event.clientX - event.currentTarget.getBoundingClientRect().left) / row.getBoundingClientRect().width * duration));
      }}
      onClick={(event) => {
        if (cutMode) {
          if (!busy && event.detail > 0) cut.cut(clip, event.clientX, event.currentTarget);
          return;
        }
        select(event);
      }}><ClipWaveform clip={clip} duration={duration} paused={busy} /><span className="timeline-clip-name">{clip.type === "Text" && <span aria-hidden="true" className="timeline-text-symbol">T</span>}{clip.name}</span></Button>
    {!cutMode && <div className="track-trim" data-clip={clip.id} data-layer-target={clip.id} style={place} onPointerEnter={() => onHover(clip.id)} onClick={(event) => { if (!drag.moved.current) select(event); }}>
      <TimelineTrimHandles layer={clip} duration={duration} frameRate={frameRate} busy={busy} execute={execute} drag={drag} bounds={bounds} className="track-trim-handle" handleStyle={(edge) => edge === "in" ? { left: 0 } : { right: 0 }} />
    </div>}
    <ClipEdges clip={clip} start={drag.start} end={drag.endTime} duration={duration} frameRate={frameRate} reachable={!cutMode && (hovered || selectedLayers.includes(clip.id))} busy={busy || Boolean(cutMode)} rowClips={clips} execute={execute} />
  </>;
}
