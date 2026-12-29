import type { SpeedPoint, SpeedPreset } from "../types/clip-tools";

const points = (...values: [number, number][]): SpeedPoint[] => values.map(([at, speed]) => ({ at, speed }));

export const SPEED_PRESETS: SpeedPreset[] = [
  { id: "slowMiddle", label: "Zeitlupe in der Mitte", points: points([0, 200], [0.35, 200], [0.45, 30], [0.55, 30], [0.65, 200], [1, 200]) },
  { id: "fastMiddle", label: "Schnell in der Mitte", points: points([0, 60], [0.3, 60], [0.45, 400], [0.55, 400], [0.7, 60], [1, 60]) },
  { id: "fastStart", label: "Schneller Einstieg", points: points([0, 500], [0.3, 400], [0.5, 100], [1, 100]) },
  { id: "fastEnd", label: "Schneller Ausstieg", points: points([0, 100], [0.5, 100], [0.7, 400], [1, 500]) },
  { id: "accelerate", label: "Immer schneller", points: points([0, 50], [1, 300]) },
  { id: "decelerate", label: "Immer langsamer", points: points([0, 300], [1, 50]) },
  { id: "pulse", label: "Auf und ab", points: points([0, 300], [0.2, 50], [0.4, 300], [0.6, 50], [0.8, 300], [1, 50]) },
];

export function rampedSeconds(points: SpeedPoint[], seconds: number) {
  return points.slice(1).reduce((total, point, index) => {
    const before = points[index];
    return total + 200 * (point.at - before.at) * seconds / (before.speed + point.speed);
  }, 0);
}

const SLOWEST = Math.log(20);
const FASTEST = Math.log(600);

export function speedCurvePath(points: SpeedPoint[], width: number, height: number) {
  return points.map((point, index) => {
    const level = (Math.log(point.speed) - SLOWEST) / (FASTEST - SLOWEST);
    return `${index ? "L" : "M"}${(point.at * width).toFixed(1)} ${((1 - level) * height).toFixed(1)}`;
  }).join("");
}
