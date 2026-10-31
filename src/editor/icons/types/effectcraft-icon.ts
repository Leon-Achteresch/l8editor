export type EffectcraftIconKind = "eye" | "speaker" | "solo" | "lock" | "shy" | "collapse" | "quality" | "fx" | "frameBlend" | "motionBlur" | "adjustment" | "threeD" | "stopwatch" | "pickWhip";

export interface EffectcraftIconProps {
  kind: EffectcraftIconKind;
  size?: number;
}
