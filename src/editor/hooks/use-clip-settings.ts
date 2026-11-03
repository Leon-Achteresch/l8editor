import { useRef, useState } from "react";
import type { TimelineClipSettingsProps } from "../types/timeline-track";

const FRAME_DURATION_TOLERANCE = 1e-6;

export function useClipSettings({ clip, tracks, duration, frameRate, busy, onChange }: TimelineClipSettingsProps) {
  const assigned = tracks.find((item) => item.layers.includes(clip.id))?.id ?? "";
  const source = JSON.stringify([clip.id, assigned, clip.in, clip.out]);
  const [previousSource, setPreviousSource] = useState(source);
  const [track, setTrack] = useState(assigned);
  const [start, setStart] = useState(clip.in);
  const [end, setEnd] = useState(clip.out);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const currentClip = useRef(clip.id);
  currentClip.current = clip.id;
  if (previousSource !== source) {
    setPreviousSource(source);
    setTrack(assigned); setStart(clip.in); setEnd(clip.out); setError(null);
  }
  const compatibleTracks = tracks.filter((item) => (item.kind === "audio") === Boolean(clip.audioOnly));
  const valid = compatibleTracks.some((item) => item.id === track) && Number.isFinite(start) && Number.isFinite(end)
    && frameRate > 0 && start >= 0 && end <= duration && end - start >= 1 / frameRate - FRAME_DURATION_TOLERANCE;
  const disabled = busy || pending || Boolean(clip.switches?.locked);
  const dirty = track !== assigned || start !== clip.in || end !== clip.out;
  async function save() {
    if (disabled || saving.current || !valid || !dirty) return;
    const requestedClip = clip.id;
    saving.current = true; setPending(true); setError(null);
    try {
      if (!await onChange(track, start, end) && currentClip.current === requestedClip) setError("Clip konnte nicht übernommen werden.");
    } catch (cause) {
      if (currentClip.current === requestedClip) setError(cause instanceof Error ? cause.message : "Clip konnte nicht übernommen werden.");
    } finally { saving.current = false; setPending(false); }
  }
  return { track, setTrack, start, setStart, end, setEnd, compatibleTracks, valid, disabled, dirty, error, save };
}
