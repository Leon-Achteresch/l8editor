import { formatEdgeDuration } from "./lib/edge-time";
import type { EdgeReadoutProps } from "./types/transitions";

export function EdgeReadout({ seconds, frameRate, align }: EdgeReadoutProps) {
  return <output className="clip-edge-readout" data-align={align}>{formatEdgeDuration(seconds, frameRate)}</output>;
}
