import { EFFECTCRAFT_ICONS } from "./lib/effectcraft-icons";
import type { EffectcraftIconProps } from "./types/effectcraft-icon";

export function EffectcraftIcon({ kind, size = 12 }: EffectcraftIconProps) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{EFFECTCRAFT_ICONS[kind]}</svg>;
}
