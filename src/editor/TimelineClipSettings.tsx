import { useState } from "react";
import { MotionInput } from "@/components/interaction/MotionInput";
import { MotionButton } from "@/components/interaction/MotionButton";
import { timelineTrackLabel } from "./lib/timeline-tracks";
import type { TimelineClipSettingsProps } from "./types/timeline-track";

export function TimelineClipSettings({ clip, tracks, duration, frameRate, busy, onChange }: TimelineClipSettingsProps) {
  const [track, setTrack] = useState(tracks.find((item) => item.layers.includes(clip.id))?.id ?? "");
  const [start, setStart] = useState(clip.in);
  const [end, setEnd] = useState(clip.out);
  const valid = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= duration && end - start >= 1 / frameRate - 0.000001;
  return <form className="timeline-clip-settings" aria-label="Clip bearbeiten" onSubmit={(event) => {
    event.preventDefault();
    if (valid && !busy) void onChange(track, start, end);
  }}>
    <strong>{clip.name}</strong>
    <label>Spur<select aria-label="Clip-Spur" value={track} disabled={busy} onChange={(event) => setTrack(event.target.value)}>
      {tracks.filter((item) => (item.kind === "audio") === Boolean(clip.audioOnly)).map((item) => <option key={item.id} value={item.id}>{timelineTrackLabel(tracks, tracks.indexOf(item))} · {item.name}</option>)}
    </select></label>
    <label>Anfang<MotionInput aria-label="Clip-Anfang" type="number" min={0} max={duration} step={1 / frameRate} value={Number.isNaN(start) ? "" : start} disabled={busy} onChange={(event) => setStart(event.target.valueAsNumber)} /></label>
    <label>Ende<MotionInput aria-label="Clip-Ende" type="number" min={0} max={duration} step={1 / frameRate} value={Number.isNaN(end) ? "" : end} disabled={busy} onChange={(event) => setEnd(event.target.valueAsNumber)} /></label>
    <span>s</span><MotionButton type="submit" size="small" disabled={busy || !valid || !track}>Übernehmen</MotionButton>
    {!valid && <span role="status">Gültigen Zeitraum wählen.</span>}
  </form>;
}
