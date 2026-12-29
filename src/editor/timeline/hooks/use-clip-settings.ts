import { errorMessage } from "@/lib/error-message";
import { useMemo, useRef, useState } from "react";
import { clipReach } from "../lib/clip-reach";
import { timelineTrackLabels } from "../lib/timeline-tracks";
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
  const [rejectedDraft, setRejectedDraft] = useState<string | null>(null);
  const saving = useRef(false);
  const currentClip = useRef({ source });
  if (currentClip.current.source !== source) currentClip.current = { source };
  const contextToken = currentClip.current;
  const committed = useRef(new WeakMap<object, string>());
  const draftKey = JSON.stringify([track, start, end]);
  if (previousSource !== source) {
    setPreviousSource(source);
    setTrack(assigned); setStart(clip.in); setEnd(clip.out); setError(null); setRejectedDraft(null);
  }
  const kind = clip.audioOnly ? "audio" : "video";
  const labels = useMemo(() => timelineTrackLabels(tracks), [tracks]);
  const target = tracks.findIndex((item) => item.id === track && item.kind === kind);
  const trackOptions = useMemo(() => {
    const labelAt = (index: number) => `${labels[index]} · ${tracks[index].name}`;
    return {
      currentLabel: target < 0 ? "Spur wählen" : labelAt(target),
      load: () => tracks.flatMap((item, index) => item.kind === kind ? [{ value: item.id, label: labelAt(index) }] : []),
    };
  }, [tracks, labels, target, kind]);
  const reach = clipReach(clip, duration, frameRate);
  const validTiming = Number.isFinite(start) && Number.isFinite(end)
    && frameRate > 0 && start >= 0 && start < duration && end <= reach && end - start >= 1 / frameRate - FRAME_DURATION_TOLERANCE;
  const dirty = track !== assigned || start !== clip.in || end !== clip.out;
  const validation = target < 0 ? (clip.audioOnly ? "Audiospur wählen." : "Videospur wählen.")
    : validTiming || !dirty ? null : "Gültigen Zeitraum von mindestens einem Frame wählen.";
  const disabled = busy || pending || Boolean(clip.switches?.locked);
  async function save() {
    if (!dirty || committed.current.get(contextToken) === draftKey) return true;
    if (validation) { setRejectedDraft(draftKey); return false; }
    if (disabled || saving.current) return false;
    saving.current = true; setPending(true); setError(null);
    try {
      const saved = await onChange(track, start, end);
      if (currentClip.current === contextToken) {
        if (saved) committed.current.set(contextToken, draftKey);
        else setError("Clip konnte nicht übernommen werden.");
      }
      return saved;
    } catch (cause) {
      if (currentClip.current === contextToken) setError(errorMessage(cause, "Clip konnte nicht übernommen werden."));
      return false;
    } finally { saving.current = false; setPending(false); }
  }
  return { reach, track, setTrack, start, setStart, end, setEnd, trackOptions, validation, validationRejected: rejectedDraft === draftKey, disabled, dirty, error, save };
}
