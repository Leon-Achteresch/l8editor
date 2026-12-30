import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { AiModelSelectProps } from "./types/ai-model-select";

const LOADING_OPTION = { value: "", label: "Lädt …" };
const DEFAULT_MODEL = "default";

export function AiModelSelect({ models, value, loading, disabled, nameOf = (id) => id, onChange }: AiModelSelectProps) {
  const names = value && !models.includes(value) ? [value, ...models] : models;
  if (!names.length && !loading) return null;
  const options = names.length ? names.map((name) => ({ value: name, label: name === DEFAULT_MODEL ? "Standard" : nameOf(name) })) : [LOADING_OPTION];
  return <StudioSelect aria-label="Modell" options={options} value={value ?? ""} disabled={disabled || loading} onValueChange={onChange} />;
}
