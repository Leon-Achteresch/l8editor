import { fadeCurvePoints } from "./lib/fade-curve";
import type { FadeCurveShapeProps } from "./types/transitions";

export function FadeCurveShape({ curve, side, medium }: FadeCurveShapeProps) {
  const points = fadeCurvePoints(curve, medium, side);
  return <svg className="clip-fade-curve" data-medium={medium} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={`0,0 ${points} 100,0`} />
    <polyline points={points} vectorEffect="non-scaling-stroke" />
  </svg>;
}
