import type { PropertyContext } from "../types/properties";

export function keyCompTime(layerTime: number, context: Pick<PropertyContext, "start" | "stretch">): number {
  return context.start + layerTime * context.stretch / 100;
}
