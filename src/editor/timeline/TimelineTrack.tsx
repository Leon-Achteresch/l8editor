import { useTimelineCutPreview } from "./hooks/use-timeline-cut-preview";
import { TimelineCutPreview } from "./TimelineCutPreview";
import { timelineDropTime } from "./lib/timeline-drop-time";
import { snapTolerance } from "./lib/snap-edges";
import { useState } from "react";
import { useCollabStore } from "@/features/collab/lib/collab-store";
import { TimelineTrackClip } from "./TimelineTrackClip";
import { TrackHeader } from "./TrackHeader";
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
      {clips.map((clip) => <TimelineTrackClip key={clip.id} clip={clip} clips={clips} duration={duration} frameRate={frameRate} busy={busy} selectedLayers={selectedLayers} execute={execute}
        cutMode={cutMode} cut={cut} cutHover={preview?.layer === clip.id} groups={groups} peer={marks[clip.id]} hovered={hovered === clip.id} onHover={setHovered} />)}
      {preview && <TimelineCutPreview time={preview.time} duration={duration} frameRate={frameRate} valid={preview.valid} pending={pendingCut?.layer === preview.layer && pendingCut.time === preview.time} />}
    </div>
  </section>;
}
