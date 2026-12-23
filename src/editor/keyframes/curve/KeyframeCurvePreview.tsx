import { CURVE_SIZE } from "./lib/keyframe-curve";
import type { KeyframeCurvePreviewProps } from "./types/keyframe-curve";

export function KeyframeCurvePreview({ path }: KeyframeCurvePreviewProps) {
  return <figure className="keyframe-assist-curve">
    <svg viewBox={`-4 -4 ${CURVE_SIZE.width + 8} ${CURVE_SIZE.height + 8}`} role="img" aria-label="Verlauf zwischen zwei Keyframes"><path d={path} className="keyframe-assist-after" /></svg>
  </figure>;
}
