export function timelineTimecode(time: number, frameRate: number): string {
  const fps = Math.max(1, Math.round(frameRate));
  const frames = Math.max(0, Math.floor(time * fps + 0.00001));
  return [
    Math.floor(frames / fps / 3600),
    Math.floor(frames / fps / 60) % 60,
    Math.floor(frames / fps) % 60,
    frames % fps,
  ].map((value) => String(value).padStart(2, "0")).join(":");
}
