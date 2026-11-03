export function cutTime(clientX: number, left: number, width: number, duration: number, frameRate: number) {
  if (![clientX, left, width, duration, frameRate].every(Number.isFinite) || width <= 0 || duration <= 0 || frameRate <= 0) return null;
  return Math.round((clientX - left) / width * duration * frameRate) / frameRate;
}
