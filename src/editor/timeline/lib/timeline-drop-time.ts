export function timelineDropTime(clientX: number, left: number, width: number, duration: number, offset: number): number | null {
  if (![clientX, left, width, duration, offset].every(Number.isFinite) || width <= 0 || duration <= 0) return null;
  return Math.max(0, (clientX - left) / width * duration - offset);
}
