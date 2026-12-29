const parameterLabels = new Map<string, string>();
const optionLabels = new Map<string, string>();
let loading: Promise<void> | undefined;

export function loadEffectLabels(): Promise<void> {
  loading ??= import("./effect-labels.json").then(({ default: labels }) => {
    for (const [name, label] of Object.entries(labels.parameters)) parameterLabels.set(name, label);
    for (const [name, label] of Object.entries(labels.options)) optionLabels.set(name, label);
  }).catch((error: unknown) => {
    loading = undefined;
    console.error("Die deutschen Namen der Effektwerte fehlen.", error);
  });
  return loading;
}

export const effectParameterLabel = (name: string) => parameterLabels.get(name);
export const effectOptionLabel = (name: string) => optionLabels.get(name);
