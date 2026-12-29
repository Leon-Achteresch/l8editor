import type { AddonPoint } from "../types/addon-point";

export function clampShare(value: number) {
  return Math.min(1, Math.max(0, Math.round(value * 1000) / 1000));
}

export function readPoint(value: unknown): AddonPoint {
  if (!Array.isArray(value)) return [0.5, 0.5];
  const [x, y] = value.map(Number);
  return [Number.isFinite(x) ? clampShare(x) : 0.5, Number.isFinite(y) ? clampShare(y) : 0.5];
}
