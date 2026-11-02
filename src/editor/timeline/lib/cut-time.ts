export function cutTime(clientX: number, left: number, width: number, duration: number, frameRate: number) {
  if (width <= 0) return null;
  return Math.round((clientX - left) / width * duration * frameRate) / frameRate;
}
