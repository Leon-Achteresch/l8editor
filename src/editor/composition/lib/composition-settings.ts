import { z } from "zod";
import type { CompositionSettingsDraft, CompositionSettingsFormProps } from "../types/composition-settings";

export const COMPOSITION_SETTING_FIELDS = ["name", "width", "height", "frameRate", "duration"] as const;

export const COMPOSITION_FORMATS = [
  { value: "hd", label: "16:9 · HD", width: 1280, height: 720 },
  { value: "full-hd", label: "16:9 · Full HD", width: 1920, height: 1080 },
  { value: "4k", label: "16:9 · 4K", width: 3840, height: 2160 },
  { value: "vertical", label: "9:16 · Hochformat", width: 1080, height: 1920 },
  { value: "square", label: "1:1 · Quadrat", width: 1080, height: 1080 },
  { value: "portrait", label: "4:5 · Portrait", width: 1080, height: 1350 },
];

// Match the native composition limits; invalid sizes must not be silently clamped.
const dimension = z.number().int().min(4).max(30_000);
const settingsSchema = z.object({
  name: z.string().trim().min(1),
  width: dimension,
  height: dimension,
  frameRate: z.number().min(0.001).max(1000),
  duration: z.number().positive(),
}).refine((value) => value.duration * value.frameRate >= 1 - 1e-7, { message: "Mindestens ein Frame erforderlich.", path: ["duration"],
  when: (payload) => payload.issues.every((issue) => issue.path?.[0] !== "duration" && issue.path?.[0] !== "frameRate") });

function validateCompositionSettings(draft: CompositionSettingsDraft) {
  return settingsSchema.safeParse({ name: draft.name, width: Number(draft.width), height: Number(draft.height),
    frameRate: Number(draft.frameRate), duration: Number(draft.duration) });
}

export function invalidCompositionFields(draft: CompositionSettingsDraft): (keyof CompositionSettingsDraft)[] {
  const parsed = validateCompositionSettings(draft);
  if (parsed.success) return [];
  return COMPOSITION_SETTING_FIELDS.filter((field) => parsed.error.issues.some((issue) => issue.path[0] === field));
}

export function parseCompositionSettings(draft: CompositionSettingsDraft) {
  const parsed = validateCompositionSettings(draft);
  if (!parsed.success) throw new Error("Name und Werte prüfen: 4–30.000 px, 0,001–1.000 fps, mindestens ein Frame.");
  return parsed.data;
}

export function compositionSettingsDraft(comp: CompositionSettingsFormProps["comp"]): CompositionSettingsDraft {
  return { name: comp.name, width: String(comp.width), height: String(comp.height),
    frameRate: String(Number(comp.frameRate.toFixed(3))), duration: String(Number(comp.duration.toFixed(6))) };
}

export function compositionSettingsChanges(draft: CompositionSettingsDraft, comp: CompositionSettingsFormProps["comp"]) {
  const initial = compositionSettingsDraft(comp);
  const values = parseCompositionSettings({ ...draft,
    frameRate: draft.frameRate === initial.frameRate ? String(comp.frameRate) : draft.frameRate,
    duration: draft.duration === initial.duration ? String(comp.duration) : draft.duration });
  const changes: Record<string, unknown> = {};
  for (const field of COMPOSITION_SETTING_FIELDS) {
    if (draft[field] !== initial[field]) changes[field] = values[field];
  }
  return changes;
}
