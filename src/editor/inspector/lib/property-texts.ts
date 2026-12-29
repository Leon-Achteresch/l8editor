import type { PropertyTexts } from "../types/property-texts";
import { loadEffectLabels } from "./effect-labels";

const listeners = new Set<() => void>();
let texts: PropertyTexts | null = null;

export async function loadPropertyTexts() {
  if (texts) return;
  const [{ optionLabel, propertyLabel }, { effectGroupLabel, germanEffectName }] = await Promise.all([import("./property-labels"), import("../../effects/lib/effect-names"), loadEffectLabels()]);
  texts = { optionLabel, propertyLabel, effectGroupLabel, germanEffectName };
  for (const listener of listeners) listener();
}

export const propertyTexts = () => texts;

export function subscribePropertyTexts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
