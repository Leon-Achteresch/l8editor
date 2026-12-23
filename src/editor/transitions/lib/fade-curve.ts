import type { EdgeMedium, EdgeSide, FadeCurve } from "../types/transitions";

const EXPONENT = 4;
const CURVE_STEPS = 16;

export function fadeLevel(curve: FadeCurve, medium: EdgeMedium, progress: number) {
  const p = Math.max(0, Math.min(1, progress));
  if (curve === "exponential") return (Math.exp(EXPONENT * p) - 1) / (Math.exp(EXPONENT) - 1);
  if (curve === "smooth") return medium === "audio" ? Math.sin(p * Math.PI / 2) : p * p * (3 - 2 * p);
  return p;
}

export function fadeCurvePoints(curve: FadeCurve, medium: EdgeMedium, side: EdgeSide) {
  const steps = curve === "linear" ? 1 : CURVE_STEPS;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const x = index / steps;
    const level = fadeLevel(curve, medium, side === "start" ? x : 1 - x);
    return `${Number((x * 100).toFixed(2))},${Number(((1 - level) * 100).toFixed(2))}`;
  }).join(" ");
}
