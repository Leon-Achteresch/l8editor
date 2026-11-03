import type { PropertyContext, PropertyGroup } from "../../types/properties";

export type EffectAction = "effect.reset" | "effect.duplicate" | "effect.remove";

export interface EffectActionsProps {
  effect: Pick<PropertyGroup, "uid" | "name">;
  context: PropertyContext;
}
