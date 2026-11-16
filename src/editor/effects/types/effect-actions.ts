import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

export type EffectAction = "effect.reset" | "effect.duplicate" | "effect.remove";

export interface EffectActionsProps {
  effect: Pick<PropertyGroup, "uid" | "name">;
  context: PropertyContext;
}

export interface SaveEffectValuesFeedback {
  target: object;
  message: string;
  error: boolean;
}
