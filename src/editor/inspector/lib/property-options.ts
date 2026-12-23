import type { StudioSelectProps } from "@/components/interaction/types/studio-select";
import type { PropertyContext, PropertyValue } from "../types/properties";

const NO_LAYER = "null";
const BOOLEAN_OPTIONS = [{ value: "true", label: "An" }, { value: "false", label: "Aus" }];

function layerChoices(layers: NonNullable<PropertyContext["layers"]>, draft: string): StudioSelectProps["options"] {
  const labels = () => layers.map(({ id, name }, index) => ({ value: id, label: `${index + 1}. ${name}` }));
  const current = layers.findIndex(({ id }) => String(id) === draft);
  return {
    currentLabel: draft === NO_LAYER ? "Keine" : current < 0 ? "Unbekannte Ebene" : `${current + 1}. ${layers[current].name}`,
    load: () => [{ value: NO_LAYER, label: "Keine" }, ...labels()],
  };
}

export function propertyChoices({ type, options }: Pick<PropertyValue, "type" | "options">, layers: PropertyContext["layers"], draft: string): StudioSelectProps["options"] | null {
  if (type === "bool") return BOOLEAN_OPTIONS;
  if (type === "layer" && layers) return layerChoices(layers, draft);
  if (!options?.length) return null;
  if (options.some((option) => String(option.value) === draft)) return options;
  return [...options, { value: draft, label: `Unbekannt (${draft})`, disabled: true }];
}
