import type { KeyframeCurve } from "../types/keyframe-curve";

export const CURVE_SIZE = { width: 320, height: 120 };
export const EASY_EASE_INFLUENCE = "33.33";

const PERCENT = 100;

function influence(text: string) {
  const value = text.trim() ? Number(text) : Number.NaN;
  return value > 0 && value <= PERCENT ? value : null;
}

export function curveCommand({ kind, leave, arrive }: KeyframeCurve) {
  if (kind !== "soft") return { command: "keys.interpolation", params: { interpolation: kind } };
  const outInfluence = influence(leave);
  const inInfluence = influence(arrive);
  if (outInfluence === null || inInfluence === null) return null;
  return { command: "keys.velocity", params: { outSpeed: 0, outInfluence, inSpeed: 0, inInfluence } };
}

export function curvePath({ kind, leave, arrive }: KeyframeCurve) {
  const { width, height } = CURVE_SIZE;
  if (kind === "hold") return `M0 ${height}L${width} ${height}L${width} 0`;
  if (kind === "linear") return `M0 ${height}L${width} 0`;
  const start = (influence(leave) ?? 0) / PERCENT * width;
  const end = width - (influence(arrive) ?? 0) / PERCENT * width;
  return `M0 ${height}C${start} ${height} ${end} 0 ${width} 0`;
}
