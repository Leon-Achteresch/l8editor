import type { PropertyContext } from "../../types/properties";

export const MATTE_KINDS = [
  { value: "alpha", label: "Deckkraft" },
  { value: "alphainverted", label: "Deckkraft umgekehrt" },
  { value: "luma", label: "Helligkeit" },
  { value: "lumainverted", label: "Helligkeit umgekehrt" },
];

export function currentMatte(context: PropertyContext) {
  const matte = context.layers?.find((layer) => layer.id === context.layer)?.trackMatte;
  return matte ? { layer: matte.layer, kind: matte.kind.toLowerCase().replace(/ matte$/, "").replace(/ /g, "") } : null;
}
