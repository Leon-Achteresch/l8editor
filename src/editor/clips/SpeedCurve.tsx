import { speedCurvePath } from "./lib/speed-presets";
import type { SpeedCurveProps } from "./types/clip-tools";

const WIDTH = 64;
const HEIGHT = 28;

export function SpeedCurve({ points }: SpeedCurveProps) {
  return <svg className="speed-curve" viewBox={`-2 -2 ${WIDTH + 4} ${HEIGHT + 4}`} aria-hidden="true">
    <path d={speedCurvePath(points, WIDTH, HEIGHT)} />
  </svg>;
}
