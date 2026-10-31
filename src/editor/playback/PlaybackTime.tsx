import { usePreviewTime } from "./hooks/use-preview-time";
import type { PlaybackTimeProps } from "./types/preview";

export function PlaybackTime({ time, clock }: PlaybackTimeProps) {
  const displayed = usePreviewTime(clock, time);
  return <output>{displayed.toFixed(3)}<span>s</span></output>;
}
