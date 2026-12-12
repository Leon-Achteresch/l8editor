import type { Snapshot } from "../../../types/editor";
import type { AudioKeyframesTarget } from "../types/audio-keyframes";

export const AUDIO_TARGETS: readonly { value: AudioKeyframesTarget; label: string }[] = [
  { value: "none", label: "Keine" },
  { value: "transform/scale", label: "Skalierung" },
  { value: "transform/position", label: "Position" },
  { value: "transform/rotation", label: "Drehung" },
  { value: "transform/opacity", label: "Deckkraft" },
];
export const AUDIO_KEYFRAMES_COMMAND = "keys.audioToKeyframes";
export const DEFAULT_STRENGTH = "1";
const MAX_STRENGTH = 10_000;

export function compHasAudio(comp: Snapshot["comp"]) {
  return Boolean(comp?.layers.some((layer) => layer.hasAudio));
}

export function parseStrength(text: string) {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isFinite(value) && Math.abs(value) <= MAX_STRENGTH ? value : null;
}

export function audioKeyframesParams(comp: number, layer: number | null, target: AudioKeyframesTarget, strength: number) {
  if (target === "none" || layer === null) return { comp };
  return { comp, bind: { layer, path: target, strength } };
}
