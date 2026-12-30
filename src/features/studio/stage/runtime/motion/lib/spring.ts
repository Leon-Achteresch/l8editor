import type { SpringOptions, StaggerOptions } from "../types/motion";
import { random } from "./noise";

const SETTLED = 0.0004;

export function spring(time: number, options: SpringOptions = {}): number {
  const { delay = 0, stiffness = 120, damping = 14, mass = 1, from = 0, to = 1 } = options;
  const elapsed = time - delay;
  if (elapsed <= 0) return from;
  const frequency = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  if (ratio >= 1) return from + (to - from) * (1 - Math.exp(-frequency * elapsed) * (1 + frequency * elapsed));
  const swell = Math.exp(-ratio * frequency * elapsed);
  if (swell < SETTLED) return to;
  const damped = frequency * Math.sqrt(1 - ratio * ratio);
  const swing = Math.cos(damped * elapsed) + ((ratio * frequency) / damped) * Math.sin(damped * elapsed);
  return from + (to - from) * (1 - swell * swing);
}

export function stagger(index: number, step = 0.05, { from = "start", count = 0 }: StaggerOptions = {}): number {
  if (from !== "start" && count < 1) throw new Error(`motion.stagger: from "${from}" braucht count, die Anzahl der Teile.`);
  if (from === "end") return (count - 1 - index) * step;
  if (from === "center") return Math.abs(index - (count - 1) / 2) * step;
  if (from === "random") return random(`stagger${index}`) * (count - 1) * step;
  return index * step;
}
