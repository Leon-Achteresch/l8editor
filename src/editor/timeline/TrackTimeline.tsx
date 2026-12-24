import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import "./track-timeline.css";
import { m } from "motion/react";
import { Plus } from "lucide-react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Button } from "@/components/ui/button";
import { TimelineNavigation } from "./TimelineNavigation";
import { PeerTimeline } from "@/features/collab/lib/session-parts";
import { WhileCollaborating } from "@/features/collab/WhileCollaborating";
import { TimelinePlayhead } from "./TimelinePlayhead";
import { EmptyTimelineStart } from "./EmptyTimelineStart";
import { TimelineTools } from "./TimelineTools";
import { TimelineZoom } from "./TimelineZoom";
import { TimelineTrack } from "./TimelineTrack";
import { TimelineClipSettings } from "./TimelineClipSettings";
import { useTimelineTracks } from "./hooks/use-timeline-tracks";
import { useState } from "react";
import type { TimelineProps } from "./types/timeline";
import { useTimelineWheel } from "./hooks/use-timeline-wheel";
import { useTimelineViewState } from "./hooks/use-timeline-view-state";

export function TrackTimeline({ comp, time: editorTime, selectedLayers, busy, execute, clock, cache, scrub, cutMode, pendingCut, onCut, toolsSlot, onTemplates, active = true }: TimelineProps) {
  const { reveal } = useMotionFeedback();
  const [zoom, setZoom] = useTimelineViewState(comp?.id, "tracksZoom", 1);
  const scroller = useTimelineWheel({ zoom, onZoom: setZoom });
  const [draft, setDraft] = useState<number | null>(null);
  const duration = Math.max(comp?.duration ?? 1, 0.001);
  const frameRate = comp?.frameRate || 30;
  const { tracks, labels, clips, addTrack, dropClip, updateClip, trackActions } = useTimelineTracks({ comp, execute });
  const selected = comp?.layers.find((clip) => selectedLayers.includes(clip.id));
  return <m.section {...reveal} className="layer-timeline track-timeline" data-cut-mode={cutMode} aria-label="Timeline">
    <TimelineTools slot={toolsSlot} active={active}>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("video")}><Plus aria-hidden="true" />Videospur</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("audio")}><Plus aria-hidden="true" />Audiospur</Button>
    </TimelineTools>
    <div ref={scroller} className="layer-timeline-scroll"><div className="layer-timeline-content" style={{ width: `calc(var(--layer-header-width) + (100% - var(--layer-header-width)) * ${zoom})` }}>
      <div className="layer-timeline-top">
        <div className="layer-column-labels"><GlossaryTerm>Spur</GlossaryTerm></div>
        <TimelineNavigation duration={duration} frameRate={frameRate} clock={clock} time={editorTime} draft={draft} busy={busy} active={Boolean(comp)} workArea={comp?.workArea} markers={comp?.markers} comp={comp?.id} execute={execute} onDraft={setDraft} scrub={scrub} cache={cache} />
      </div>
      {tracks.map((track, index) => <TimelineTrack cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} frameRate={frameRate} key={track.id} track={track} label={labels[index]} clips={clips[index]} duration={duration} busy={busy} selectedLayers={selectedLayers} execute={execute} onDropClip={dropClip} actions={trackActions} groups={comp?.clipGroups} />)}
      {!comp && <p className="layer-timeline-empty">Keine Komposition geöffnet.</p>}
      {comp && !comp.layers.length && <EmptyTimelineStart busy={busy} execute={execute} onTemplates={onTemplates} />}
      <TimelinePlayhead clock={clock} time={editorTime} draft={draft} duration={duration} frameRate={frameRate} />
      {comp && <WhileCollaborating><PeerTimeline comp={comp.id} duration={duration} /></WhileCollaborating>}
    </div></div>
    <footer className="studio-panel-bar layer-timeline-footer">
      {selected ? <TimelineClipSettings key={`${comp?.id}:${selected.id}`} clip={selected} tracks={tracks} duration={duration} frameRate={frameRate} busy={busy}
        clipTime={comp && selectedLayers.length === 1 ? { comp: comp.id, execute } : undefined}
        onChange={(target, start, end) => updateClip(selected, target, start, end)} />
        : <span className="studio-meta">{comp?.layers.length ?? 0} {comp?.layers.length === 1 ? "Ebene" : "Ebenen"}</span>}
      <span className="studio-panel-bar-spacer" />
      <TimelineZoom zoom={zoom} onZoom={setZoom} />
    </footer>
  </m.section>;
}
