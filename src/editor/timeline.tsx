import { MotionInput } from "@/components/interaction/MotionInput";
import { ZoomIn, ZoomOut } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { timelineTimecode } from "./lib/timeline-timecode";
import "./timeline.css";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Button } from "@/components/ui/button";
import { TimelineTrack } from "./TimelineTrack";
import { TimelineClipSettings } from "./TimelineClipSettings";
import { timelineTrackLabel } from "./lib/timeline-tracks";
import { useTimelineTracks } from "./hooks/use-timeline-tracks";
import { useState } from "react";
import type { TimelineProps } from "./types/timeline";
import { usePreviewTime } from "./playback/hooks/use-preview-time";

export function Timeline({ comp, time: editorTime, selectedLayers, busy, execute, clock, cutMode, onCut }: TimelineProps) {
  const time = usePreviewTime(clock, editorTime);
  const { reveal } = useMotionFeedback();
  const [zoom, setZoom] = useState(1);
  const [draft, setDraft] = useState<number | null>(null);
  const maxTime = comp ? Math.max(0, comp.duration - 1 / comp.frameRate) : 0;
  const position = Math.min(maxTime, draft ?? time);
  const duration = Math.max(comp?.duration ?? 1, 0.001);
  const frameRate = comp?.frameRate || 30;
  const { tracks, addTrack, dropClip, updateClip } = useTimelineTracks({ comp, execute });
  const selected = comp?.layers.find((clip) => selectedLayers.includes(clip.id));
  return <m.section {...reveal} className="timeline" data-cut-mode={cutMode} aria-label="Timeline"><div className="timeline-heading"><h2>{comp?.name ?? "Timeline"}<span>{comp?.layers.length ?? 0} Ebenen</span></h2><output aria-label="Timeline-Zeit">{timelineTimecode(position, frameRate)}</output>
      <div className="timeline-zoom"><IconButton icon={<ZoomOut size={14} />} title="Timeline verkleinern" tooltip="Timeline verkleinern" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom - 1))} />
        <label><span className="sr-only">Timeline-Zoom</span><MotionInput aria-label="Timeline-Zoom" type="range" min={1} max={8} step={1} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
        <IconButton icon={<ZoomIn size={14} />} title="Timeline vergrößern" tooltip="Timeline vergrößern" disabled={zoom === 8} onClick={() => setZoom(Math.min(8, zoom + 1))} /></div></div>
    <div className="timeline-track-actions">
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("video")}>+ Videospur</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => addTrack("audio")}>+ Audiospur</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => { void execute("layer.newText", { text: "Text", size: 80 }); }}>+ Text</Button>
    </div>
    <div className="timeline-scroll"><div className="timeline-content" style={{ width: `${zoom * 100}%` }}>
    <label className="timeline-scrubber"><span className="sr-only">Zeitposition</span><MotionInput aria-label="Zeitposition" type="range" min={0} max={maxTime} step={1 / (comp?.frameRate || 30)} disabled={busy || !comp} value={position}
      onChange={(event) => setDraft(Number(event.target.value))}
      onBlur={() => setDraft(null)}
      onPointerUp={(event) => { void execute("time.set", { time: Number(event.currentTarget.value) }); setDraft(null); }}
      onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) { void execute("time.set", { time: Number(event.currentTarget.value) }); setDraft(null); } }} />
    </label>

    <div className="timeline-ruler" aria-hidden="true">{Array.from({ length: 9 }, (_, tick) => <span key={tick}>{timelineTimecode(duration * tick / 8, frameRate)}</span>)}</div>
    <div className="timeline-tracks">{tracks.map((track, index) => <TimelineTrack cutMode={cutMode} onCut={onCut} frameRate={frameRate} key={track.id} track={track} label={timelineTrackLabel(tracks, index)} clips={comp?.layers.filter((clip) => track.layers.includes(clip.id)) ?? []} duration={duration} busy={busy} selectedLayers={selectedLayers} execute={execute} onDropClip={dropClip} />)}</div>
    <div className="timeline-cursor-area" aria-hidden="true"><b className="timeline-cursor" style={{ left: `${100 * position / duration}%` }} /></div>
    {!comp?.layers.length && <p className="timeline-empty">Deine Ebenen erscheinen hier.</p>}
    </div></div>
    {selected && <TimelineClipSettings key={`${comp?.id}:${selected.id}:${selected.in}:${selected.out}:${tracks.find((track) => track.layers.includes(selected.id))?.id}`} clip={selected} tracks={tracks} duration={duration} frameRate={frameRate} busy={busy}
      onChange={(target, start, end) => updateClip(selected.id, target, start, end)} />}
  </m.section>;
}
