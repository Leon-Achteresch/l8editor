import type { Stop } from "../types/range-slider-inline";

export const STOP_COUNT = 10;

export const HANDLE_START = 8;

export const HANDLE_END_INSET = 12;

export const TEXT_INSET = 20;

// Matches RangeSlider's bouncy grab and release feedback.
export const SPRING_BOUNCY = { type: "spring", stiffness: 500, damping: 14, mass: 0.7 } as const;

export function mapBetweenStops(stops: Stop[], point: number, from: keyof Stop, to: keyof Stop) {
  const upperIndex = stops.findIndex((stop) => stop[from] >= point);
  const upper = stops[upperIndex < 0 ? stops.length - 1 : upperIndex];
  const lower = stops[Math.max(0, upperIndex - 1)];
  if (lower[from] === upper[from]) return upper[to];
  return (
    lower[to] + ((point - lower[from]) / (upper[from] - lower[from])) * (upper[to] - lower[to])
  );
}

export function nearestStop(stops: Stop[], x: number) {
  return stops.reduce((nearest, stop) =>
    Math.abs(stop.x - x) < Math.abs(nearest.x - x) ? stop : nearest,
  );
}
