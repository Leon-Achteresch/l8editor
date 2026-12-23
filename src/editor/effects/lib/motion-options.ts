import type { MotionDirection, MotionEase, MotionOptions, MotionOrder, MotionPlace, MotionPreset, MotionUnit } from "../types/motion-preset";

const DEFAULT_LAYER_OFFSET = 0.08;
const SHORT_LIMIT = 3;
const LOOP_LIMIT = 10;

export const UNITS: readonly MotionUnit[] = ["character", "word", "line"];
export const ORDERS: readonly MotionOrder[] = ["forward", "backward", "random"];
export const PLACES: readonly MotionPlace[] = ["start", "playhead", "end"];

export const EASE_LABELS: Record<MotionEase, string> = {
  soft: "Weich", snappy: "Knackig", overshoot: "Schwung", bounce: "Prallen", elastic: "Federn", linear: "Gleichmäßig",
};
export const UNIT_LABELS: Record<MotionUnit, string> = { character: "Buchstabe", word: "Wort", line: "Zeile" };
export const ORDER_LABELS: Record<MotionOrder, string> = { forward: "Vorwärts", backward: "Rückwärts", random: "Zufällig" };
export const PLACE_LABELS: Record<MotionPlace, string> = { start: "Ebenenanfang", playhead: "Abspielkopf", end: "Ebenenende" };
export const DIRECTION_LABELS: Record<MotionDirection, string> = { left: "links", right: "rechts", up: "oben", down: "unten" };

const seconds = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatSeconds = (value: number) => `${seconds.format(value)} s`;
export const formatPercent = (value: number) => `${Math.round(value * 100)} %`;

export function durationRange({ mode, duration }: MotionPreset) {
  return { min: 0.1, max: Math.max(mode === "loop" ? LOOP_LIMIT : SHORT_LIMIT, duration ?? 0), step: 0.05 };
}

function defaultPlace(mode: MotionPreset["mode"]): MotionPlace | null {
  if (mode === "in") return "start";
  if (mode === "out") return "end";
  return mode === "accent" ? "playhead" : null;
}

export function defaultMotionOptions(preset: MotionPreset): MotionOptions {
  return {
    duration: preset.duration,
    direction: preset.directions[0] ?? null,
    strength: 1,
    ease: preset.eases.length ? preset.ease : null,
    unit: preset.unit,
    order: preset.order ?? "forward",
    stagger: preset.unit ? preset.stagger ?? 0.5 : null,
    place: defaultPlace(preset.mode),
    layerOffset: DEFAULT_LAYER_OFFSET,
  };
}

export function motionParams(preset: MotionPreset, options: MotionOptions, comp: number, layers: number[]): Record<string, unknown> {
  return {
    comp,
    layers,
    preset: preset.id,
    ...(options.duration !== null && { duration: options.duration }),
    ...(options.direction && { direction: options.direction }),
    ...(preset.strength && options.strength !== 1 && { strength: options.strength }),
    ...(options.ease && { ease: options.ease }),
    ...(options.unit && { unit: options.unit, order: options.order }),
    ...(options.stagger !== null && { stagger: options.stagger }),
    ...(options.place && { at: options.place }),
    ...(layers.length > 1 && { layerOffset: options.layerOffset }),
  };
}
