import { usePreviewTime } from "./hooks/use-preview-time";
import { timelineTimecode } from "../timeline/lib/timeline-timecode";
import type { PlaybackTimeProps } from "./types/preview";

export function PlaybackTime({ time, clock, frameRate }: PlaybackTimeProps) {
  const displayed = usePreviewTime(clock, time);
  return <output className="playback-time" aria-label="Aktuelle Zeit">{timelineTimecode(displayed, frameRate)}<span>{Math.floor(displayed * frameRate + 1e-6)} f</span></output>;
}
