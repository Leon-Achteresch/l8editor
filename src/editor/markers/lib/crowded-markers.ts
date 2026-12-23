import type { CompMarker } from "../types/markers";

const LABEL_PIXELS = 36;

export function crowdedMarkers(markers: CompMarker[], pixelsPerSecond: number) {
  const sorted = [...markers].sort((a, b) => a.time - b.time);
  const tight = (marker: CompMarker, index: number) => index + 1 < sorted.length && (sorted[index + 1].time - marker.time) * pixelsPerSecond < LABEL_PIXELS;
  return new Set(sorted.filter(tight).map((marker) => marker.index));
}
