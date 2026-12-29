import type { TimelineLayer } from "../types/row";

export const FEATURE_SWITCHES = [
  { command: "video", field: "video", title: "Sichtbarkeit", icon: "eye", fallback: true },
  { command: "audio", field: "audio", title: "Audio", icon: "speaker", fallback: true },
  { command: "solo", field: "solo", title: "Solo", term: "solo", icon: "solo", fallback: false },
  { command: "lock", field: "locked", title: "Sperren", icon: "lock", fallback: false },
] as const;

export const LAYER_SWITCHES = [
  { command: "shy", field: "shy", title: "Schüchtern", term: "shy", icon: "shy", fallback: false },
  { command: "collapse", field: "collapse", title: "Transformationen falten", term: "collapse", icon: "collapse", fallback: false },
  { command: "quality", field: "quality", title: "Beste Qualität", icon: "quality", fallback: "Best" },
  { command: "fx", field: "effects", title: "Effekte aktivieren", term: "effect", icon: "fx", fallback: true },
  { command: "frameBlend", field: "frame_blend", title: "Frame-Überblendung", term: "frameBlend", icon: "frameBlend", fallback: "Off" },
  { command: "motionBlur", field: "motion_blur", title: "Bewegungsunschärfe", term: "motionBlur", icon: "motionBlur", fallback: false },
  { command: "adjustment", field: "adjustment", title: "Einstellungsebene", term: "adjustmentLayer", icon: "adjustment", fallback: false },
  { command: "threeD", field: "three_d", title: "3D-Ebene", term: "threeD", icon: "threeD", fallback: false },
] as const;

export function switchIsOn(layer: TimelineLayer, spec: (typeof FEATURE_SWITCHES)[number] | (typeof LAYER_SWITCHES)[number]) {
  if (spec.command === "audio" && !switchApplies(layer, "audio")) return false;
  const value = layer.switches?.[spec.field] ?? spec.fallback;
  if (spec.field === "quality") return value === "Best";
  if (spec.field === "frame_blend") return value !== "Off";
  return value === true;
}

export function switchApplies(layer: TimelineLayer, command: string) {
  if (command === "audio") return layer.hasAudio ?? Boolean(layer.audioOnly || ["Audio", "Footage", "Video", "Composition"].includes(layer.type));
  if (["video", "lock", "shy"].includes(command)) return true;
  return !["Camera", "Light"].includes(layer.type);
}
