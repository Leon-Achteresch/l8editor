import type { Easing } from "../types/motion";

const SOLVER_STEPS = 24;

const curve = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + t ** 3;

export function bezier(x1: number, y1: number, x2: number, y2: number): Easing {
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let step = 0; step < SOLVER_STEPS; step++) {
      const middle = (low + high) / 2;
      if (curve(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return curve(y1, y2, (low + high) / 2);
  };
}

function bounce(x: number): number {
  const steepness = 7.5625;
  const span = 2.75;
  if (x < 1 / span) return steepness * x * x;
  if (x < 2 / span) return steepness * (x - 1.5 / span) ** 2 + 0.75;
  if (x < 2.5 / span) return steepness * (x - 2.25 / span) ** 2 + 0.9375;
  return steepness * (x - 2.625 / span) ** 2 + 0.984375;
}

export const ease = {
  linear: (x: number) => x,
  in: bezier(0.7, 0, 0.84, 0),
  out: bezier(0.16, 1, 0.3, 1),
  inOut: bezier(0.76, 0, 0.24, 1),
  soft: bezier(0.45, 0, 0.55, 1),
  back: bezier(0.34, 1.56, 0.64, 1),
  anticipate: bezier(0.68, -0.4, 0.27, 1.2),
  bounce: (x: number) => bounce(Math.min(1, Math.max(0, x))),
  bezier,
} satisfies Record<string, Easing | typeof bezier>;
