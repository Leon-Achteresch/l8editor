import type { TransitionScope } from "../types/transition-library";
import type { EdgeMedium, FadeCurve, TransitionDirection, TransitionKind } from "../types/transitions";

export const TRANSITION_NAMES: Record<TransitionKind, string> = {
  dissolve: "Überblendung",
  dipBlack: "Blende zu Schwarz",
  dipWhite: "Blende zu Weiß",
  wipe: "Wischen",
  push: "Schieben",
  slide: "Gleiten",
  zoom: "Zoom",
  blur: "Unschärfe",
};

export const TRANSITION_KINDS = Object.keys(TRANSITION_NAMES) as TransitionKind[];
export const TRANSITION_OPTIONS = TRANSITION_KINDS.map((value) => ({ value, label: TRANSITION_NAMES[value] }));

export const DIRECTION_OPTIONS: { value: TransitionDirection; label: string }[] = [
  { value: "right", label: "Nach rechts" },
  { value: "left", label: "Nach links" },
  { value: "up", label: "Nach oben" },
  { value: "down", label: "Nach unten" },
];

export const SCOPE_OPTIONS: { value: TransitionScope; label: string }[] = [
  { value: "both", label: "Beide Enden" },
  { value: "start", label: "Nur Anfang" },
  { value: "end", label: "Nur Ende" },
  { value: "cuts", label: "Nur Schnitte" },
];

const PICTURE_CURVES: { value: FadeCurve; label: string }[] = [
  { value: "linear", label: "Linear" },
  { value: "smooth", label: "Weich" },
  { value: "exponential", label: "Exponentiell" },
];
const SOUND_CURVES: { value: FadeCurve; label: string }[] = [
  { value: "smooth", label: "Gleiche Lautheit" },
  { value: "linear", label: "Linear" },
  { value: "exponential", label: "Exponentiell" },
];

export function curveOptions(medium: EdgeMedium) {
  return medium === "audio" ? SOUND_CURVES : PICTURE_CURVES;
}

export function isDirectional(kind: TransitionKind | undefined) {
  return kind === "wipe" || kind === "push" || kind === "slide";
}
