import { z } from "zod";

export const subtitleAnimationSchema = z.enum(["none", "fadeUpCharacters", "typewriter"]);
export const SUBTITLE_ANIMATIONS = [
  { value: "", label: "Animation wählen …", disabled: true },
  { value: "none", label: "Ohne Animation" },
  { value: "fadeUpCharacters", label: "Zeichen einblenden" },
  { value: "typewriter", label: "Schreibmaschine" },
];
export function subtitleAnimationLabel(value?: string) {
  return SUBTITLE_ANIMATIONS.find(option => option.value === (value ?? "none"))?.label ?? "Unbekannte Animation";
}
