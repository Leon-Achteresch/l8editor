import { curvePaths } from "./lib/keyframe-assist";
import type { KeyframeAssistCurveProps } from "./types/keyframe-assist";

const WIDTH = 400;
const HEIGHT = 120;

export function KeyframeAssistCurve({ property }: KeyframeAssistCurveProps) {
  const paths = curvePaths(property.before, property.after, WIDTH, HEIGHT);
  return (
    <figure className="keyframe-assist-curve">
      <svg viewBox={`-4 -4 ${WIDTH + 8} ${HEIGHT + 8}`} role="img" aria-label={`Kurve ${property.name}: vorher und nachher`}>
        {paths.before.map((d, dim) => <path key={`before-${dim}`} d={d} className="keyframe-assist-before" />)}
        {paths.after.map((d, dim) => <path key={`after-${dim}`} d={d} className="keyframe-assist-after" />)}
      </svg>
      <figcaption>
        {property.layerName} · {property.name}: {property.keysBefore} → {property.keysAfter} Keyframes
      </figcaption>
    </figure>
  );
}
