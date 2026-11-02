export function scrubTime(clientX: number, left: number, width: number, max: number, frameRate: number) {
  if (width <= 0) return 0;
  const fraction = Math.max(0, Math.min(1, (clientX - left) / width));
  const lastFrame = Math.max(0, Math.floor(max * frameRate + 1e-7));
  return Math.min(lastFrame, Math.round(fraction * max * frameRate)) / frameRate;
}
