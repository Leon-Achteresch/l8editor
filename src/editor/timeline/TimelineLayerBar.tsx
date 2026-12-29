import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { clipReach } from "./lib/clip-reach";
import { timelinePercent } from "./lib/timeline-scale";
import { trimHandleStyle } from "./lib/trim-handle";
import { useTimelineCutPreview } from "./hooks/use-timeline-cut-preview";
import { TimelineCutPreview } from "./TimelineCutPreview";
import { Button } from "@/components/ui/button";
import { ClipWaveform } from "../waveform/ClipWaveform";
import { useLayerBar } from "./hooks/use-layer-bar";
import { useState } from "react";
import { transitionLengths } from "../transitions/lib/transition-target";
import { ClipEdges } from "../transitions/ClipEdges";
import type { TimelineLayerBarProps } from "./types/row";

export function TimelineLayerBar(props: TimelineLayerBarProps) {
  const { layer, duration, frameRate, selected, busy, execute, cutMode, pendingCut } = props;
  const cut = useTimelineCutPreview(props);
  const preview = cut.preview?.layer === layer.id ? cut.preview : null;
  const drag = useLayerBar(props);
  const [hovered, setHovered] = useState(false);
  const start = Math.max(0, drag.start);
  const end = Math.min(duration, drag.endTime);
  const reach = clipReach(layer, duration, frameRate);
  const pulledOut = drag.endTime > Math.max(duration, layer.out);
  return <div className="layer-time-cell" data-guide-track data-selected={selected} onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
    <Button variant="secondary" className="layer-duration-bar" aria-label={`${layer.name} ${cutMode ? "schneiden" : "verschieben"}`} data-transition-clip={layer.id} data-transition-length={end - start} {...transitionLengths(layer)} data-transition-locked={layer.switches?.locked} data-cut-hover={Boolean(preview)} data-snapped={drag.snapped || undefined} aria-pressed={selected}
      disabled={(!cutMode && busy) || layer.switches?.locked} aria-disabled={busy || layer.switches?.locked} style={{ left: `${timelinePercent(start, duration)}%`, width: `${timelinePercent(Math.max(0, end - start), duration)}%` }}
      onPointerDown={(event) => { if (!cutMode) drag.begin(event, "move"); }} onPointerEnter={(event) => cut.locate(layer, event)} onPointerLeave={cut.leave}
      onPointerMove={(event) => { cut.locate(layer, event); if (!cutMode) drag.move(event); }} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onClick={(event) => {
        if (cutMode) {
          if (!busy && event.detail > 0) cut.cut(layer, event.clientX, event.currentTarget);
          return;
        }
        if (!drag.moved.current) void execute("layer.select", { layers: [layer.id] }); }}
      onKeyDown={(event) => {
        if (cutMode || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const delta = (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 10 : 1) / frameRate;
        void execute("layer.timing", { layers: props.moving ?? [layer.id], delta });
      }}><ClipWaveform clip={layer} duration={duration} paused={busy} /><span className="timeline-clip-name">{layer.name}</span></Button>
    <ClipEdges clip={layer} start={drag.start} end={drag.endTime} duration={duration} frameRate={frameRate} reachable={!cutMode && (selected || hovered)} busy={busy || Boolean(cutMode)} execute={execute} />
    {preview && <TimelineCutPreview time={preview.time} duration={duration} frameRate={frameRate} valid={preview.valid} pending={pendingCut?.layer === layer.id && pendingCut.time === preview.time} />}
    {pulledOut && <TimelineCutPreview time={drag.endTime} duration={duration} frameRate={frameRate} valid />}
    {!cutMode && (["in", "out"] as const).map((edge) => <span key={edge} role="slider" tabIndex={busy || layer.switches?.locked ? -1 : 0}
      className="layer-trim-handle" {...guideAnchor(edge === "in" ? "timeline.layer.start" : "timeline.layer.end", layer.id)} aria-label={`${layer.name} ${edge === "in" ? "Anfang" : "Ende"}`} aria-valuemin={edge === "in" ? 0 : layer.in + 1 / frameRate}
      aria-valuemax={edge === "in" ? layer.out - 1 / frameRate : reach} aria-valuenow={layer[edge]} aria-disabled={busy || layer.switches?.locked}
      style={trimHandleStyle(edge, start, end, duration)}
      onPointerDown={(event) => drag.begin(event, edge)} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onKeyDown={(event) => {
        if (busy || layer.switches?.locked || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const value = layer[edge] + (event.key === "ArrowLeft" ? -1 : 1) / frameRate;
        const min = edge === "in" ? 0 : layer.in + 1 / frameRate;
        const max = edge === "in" ? layer.out - 1 / frameRate : reach;
        const next = Math.max(min, Math.min(max, value));
        void execute("layer.timing", { layers: [layer.id], [edge]: next, ...(edge === "out" && next > Math.max(duration, layer.out) && { extend: true }) });
      }} />)}
  </div>;
}
