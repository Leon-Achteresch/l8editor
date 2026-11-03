export function timelineTimecode(time: number, frameRate: number): string {
  if (!Number.isFinite(time) || !Number.isFinite(frameRate) || frameRate <= 0) return "—";
  const fps = Math.max(1, Math.ceil(frameRate));
  const frames = Math.max(0, Math.floor(time * frameRate + 0.00001));
  return [
    Math.floor(frames / fps / 3600),
    Math.floor(frames / fps / 60) % 60,
    Math.floor(frames / fps) % 60,
    frames % fps,
  ].map((value, index) => String(value).padStart(index === 3 && fps >= 100 ? 3 : 2, "0")).join(":");
}
