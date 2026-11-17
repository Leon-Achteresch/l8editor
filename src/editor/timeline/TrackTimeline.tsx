import { snapTimelineTime } from "./lib/timeline-scale";
import "./track-timeline.css";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Button } from "@/components/ui/button";
import { TimelineScrubber } from "./TimelineScrubber";
import { TimelineZoom } from "./TimelineZoom";
import { timelineTimecode } from "./lib/timeline-timecode";
import { TimelineTrack } from "./TimelineTrack";
import { TimelineClipSettings } from "./TimelineClipSettings";
import { timelineTrackLabel } from "./lib/timeline-tracks";
import { useTimelineTracks } from "./hooks/use-timeline-tracks";
import { useState } from "react";
import type { TimelineProps } from "./types/timeline";
import { usePreviewTime } from "../playback/hooks/use-preview-time";
import { useTimelineViewState } from "./hooks/use-timeline-view-state";

export function TrackTimeline({ comp, time: editorTime, selectedLayers, busy, execute, clock, scrub, cutMode, pendingCut, onCut }: TimelineProps) {
  const time = usePreviewTime(clock, editorTime);
  const { reveal } = useMotionFeedback();
  const [zoom, setZoom] = useTimelineViewState(comp?.id, "tracksZoom", 1);
  const [draft, setDraft] = useState<number | null>(null);
  const maxTime = comp ? snapTimelineTime(comp.duration, comp.duration, comp.frameRate) : 0;
  const position = Math.min(maxTime, draft ?? time);
  const duration = Math.max(comp?.duration ?? 1, 0.001);
  const frameRate = comp?.frameRate || 30;
  const { tracks, addTrack, dropClip, updateClip } = useTimelineTracks({ comp, execute });
  const selected = comp?.layers.find((clip) => selectedLayers.includes(clip.id));
  return <m.section {...reveal} className="timeline" data-cut-mode={cutMode} aria-label="Timeline">
    <div className="timeline-scroll"><div className="timeline-content" style={{ width: `${zoom * 100}%` }}>
    <label className="timeline-scrubber"><span className="sr-only">Zeitposition</span><TimelineScrubber max={maxTime} frameRate={frameRate} position={position} disabled={busy || !comp}
      execute={execute} onDraft={setDraft} scrub={scrub} />
    </label>

    <div className="timeline-ruler" aria-hidden="true">{Array.from({ length: 9 }, (_, tick) => <span key={tick}>{timelineTimecode(duration * tick / 8, frameRate)}</span>)}</div>
    <div className="timeline-tracks">{tracks.map((track, index) => <TimelineTrack cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} frameRate={frameRate} key={track.id} track={track} label={timelineTrackLabel(tracks, index)} clips={comp?.layers.filter((clip) => track.layers.includes(clip.id)) ?? []} duration={duration} busy={busy} selectedLayers={selectedLayers} execute={execute} onDropClip={dropClip} />)}</div>
    <div className="timeline-cursor-area" aria-hidden="true"><b className="timeline-cursor" style={{ left: `${100 * position / duration}%` }} /></div>
    {!comp?.layers.length && <p className="timeline-empty">Deine Ebenen erscheinen hier.</p>}
    </div></div>
    <footer className="studio-panel-bar layer-timeline-footer">
      {selected ? <TimelineClipSettings key={`${comp?.id}:${selected.id}`} clip={selected} tracks={tracks} duration={duration} frameRate={frameRate} busy={busy}
        audioFade={comp && selectedLayers.length === 1 && selected.audioOnly && selected.hasAudio !== false ? { comp: comp.id, execute } : undefined}
        onChange={(target, start, end) => updateClip(selected.id, target, start, end)} />
        : <span className="studio-meta">{comp?.layers.length ?? 0} Ebenen</span>}
      <span className="studio-panel-bar-spacer" />
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("video")}>+ Videospur</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("audio")}>+ Audiospur</Button>
      <TimelineZoom zoom={zoom} onZoom={setZoom} />
    </footer>
  </m.section>;
}
