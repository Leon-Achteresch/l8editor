import { transitionEdges } from "../transitions/lib/transition-target";
import { timelinePercent } from "./lib/timeline-scale";
import { useTimelineCutPreview } from "./hooks/use-timeline-cut-preview";
import { TimelineCutPreview } from "./TimelineCutPreview";
import { timelineDropTime } from "./lib/timeline-drop-time";
import { snapTolerance } from "./lib/snap-edges";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCollabStore } from "@/features/collab/lib/collab-store";
import { ClipEdges } from "../transitions/ClipEdges";
import { ClipWaveform } from "../waveform/ClipWaveform";
import { TrackHeader } from "./TrackHeader";
import { timelineLayerSelection } from "./lib/timeline-layer-selection";
import type { TimelineTrackProps } from "./types/timeline-track";

export function TimelineTrack({ track, label, clips, duration, busy, selectedLayers, execute, cutMode, pendingCut, onCut, frameRate, onDropClip, actions, groups }: TimelineTrackProps) {
  const marks = useCollabStore((state) => state.marks);
  const cut = useTimelineCutPreview({ duration, frameRate, cutMode, pendingCut, onCut });
  const preview = cut.preview && clips.some((clip) => clip.id === cut.preview?.layer) ? cut.preview : null;
  const [hovered, setHovered] = useState<number | null>(null);
  return <section className="timeline-track" data-track-kind={track.kind} data-track={track.id} aria-label={`${label} ${track.name}`}>
    <TrackHeader track={track} label={label} clips={clips} busy={busy} actions={actions} execute={execute} />
    <div className="timeline-track-clips" onPointerLeave={() => setHovered(null)} onDragOver={(event) => {
      if (!busy && event.dataTransfer.types.includes("application/x-l8-clip")) event.preventDefault();
    }} onDrop={(event) => {
      event.preventDefault();
      if (busy) return;
      const layer = Number(event.dataTransfer.getData("application/x-l8-clip"));
      const offset = Number(event.dataTransfer.getData("application/x-l8-offset"));
      const rect = event.currentTarget.getBoundingClientRect();
      if (!Number.isSafeInteger(layer) || layer <= 0 || !Number.isFinite(offset)) return;
      const time = timelineDropTime(event.clientX, rect.left, rect.width, duration, offset);
      if (time !== null) onDropClip(layer, track.id, time, event.altKey ? 0 : snapTolerance(rect.width, duration));
    }}>
      {clips.map((clip) => <Fragment key={clip.id}><Button className="timeline-track-clip" data-clip={clip.id} data-peer={marks[clip.id]} data-layer-target={clip.id} data-grouped={groups?.some((group) => group.includes(clip.id))} data-clip-type={clip.type} data-transition-clip={clip.id} data-transition-length={clip.out - clip.in} data-transition-edges={transitionEdges(clip)} data-transition-locked={clip.switches?.locked} aria-label={clip.name} title={cutMode ? undefined : clip.name} data-cut-hover={preview?.layer === clip.id} aria-pressed={selectedLayers.includes(clip.id)} disabled={(!cutMode && busy) || clip.switches?.locked} aria-disabled={busy || clip.switches?.locked} draggable={!busy && !cutMode && !clip.switches?.locked}
        style={{ left: `${timelinePercent(Math.max(0, clip.in), duration)}%`, width: `${timelinePercent(Math.max(0, Math.min(duration, clip.out) - Math.max(0, clip.in)), duration)}%` }}
        onPointerEnter={(event) => { setHovered(clip.id); cut.locate(clip, event); }} onPointerMove={(event) => cut.locate(clip, event)} onPointerLeave={cut.leave}
        onDragStart={(event) => {
          const row = event.currentTarget.parentElement;
          if (!row || busy || cutMode || clip.switches?.locked || row.getBoundingClientRect().width <= 0) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("application/x-l8-clip", String(clip.id));
          event.dataTransfer.setData("application/x-l8-offset", String((event.clientX - event.currentTarget.getBoundingClientRect().left) / row.getBoundingClientRect().width * duration));
        }}
        onClick={(event) => {
          if (cutMode) {
            if (!busy && event.detail > 0) cut.cut(clip, event.clientX, event.currentTarget);
            return;
          }
          void execute("layer.select", { layers: timelineLayerSelection(clips, clip.id, selectedLayers, event, groups), ...(event.altKey && { single: true }) }); }}><ClipWaveform clip={clip} duration={duration} paused={busy} /><span className="timeline-clip-name">{clip.type === "Text" && <span aria-hidden="true" className="timeline-text-symbol">T</span>}{clip.name}</span></Button>
        <ClipEdges clip={clip} start={clip.in} end={clip.out} duration={duration} frameRate={frameRate} reachable={!cutMode && (hovered === clip.id || selectedLayers.includes(clip.id))} busy={busy || Boolean(cutMode)} rowClips={clips} execute={execute} />
      </Fragment>)}
      {preview && <TimelineCutPreview time={preview.time} duration={duration} frameRate={frameRate} valid={preview.valid} pending={pendingCut?.layer === preview.layer && pendingCut.time === preview.time} />}
    </div>
  </section>;
}
