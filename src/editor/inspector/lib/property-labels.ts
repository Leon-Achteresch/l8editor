import { glossaryIdFor } from "@/components/glossary/lib/glossary";
import type { GlossaryId } from "@/components/glossary/types/glossary";
import { effectOptionLabel, effectParameterLabel } from "./effect-labels";
import optionLabels from "./option-labels.json";
import labels from "./property-labels.json";

const EFFECT_PATH = "effects/";
const NO_OPTION = "None";
const EFFECT_PARAMETER_PATH = /^effects\/[^/]+\/./;
const USER_NAMED_PATH = /(?:^|\/)(?:contents|masks|animators|selectors|motionTrackers|tracker)(?:#\d+)?\/[^/]+$/;
const USER_NAMED_OPTIONS_PATH = /^essential\/|(?:pathOptions\/path|geometryOptions\/animation|\/menu)$/;
const NUMBERED_NAME = /^(.+) (\d+)$/;
const LAYER_SOURCE_SUFFIX = / Source$/;

export const PROPERTY_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(labels.properties));
const DEFAULT_ITEM_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(labels.items));
const OPTION_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(optionLabels.properties));
const EXPLAINABLE_LABELS: ReadonlySet<string> = new Set(PROPERTY_LABELS.values());

function numberedLabel(name: string, labelFor: (base: string) => string | undefined): string {
  const [, base = "", number = ""] = NUMBERED_NAME.exec(name) ?? [];
  const label = labelFor(base);
  return label ? `${label} ${number}` : name;
}

function defaultItemLabel(name: string): string {
  return numberedLabel(name, (base) => DEFAULT_ITEM_LABELS.get(base));
}

function effectLabel(name: string): string {
  const labelFor = (base: string) => effectParameterLabel(base) ?? PROPERTY_LABELS.get(base);
  const label = labelFor(name);
  if (label) return label;
  const layerLabel = LAYER_SOURCE_SUFFIX.test(name) && labelFor(name.replace(LAYER_SOURCE_SUFFIX, ""));
  return layerLabel ? `Quelle: ${layerLabel}` : numberedLabel(name, labelFor);
}

export function propertyLabel(path: string, name: string): string {
  if (USER_NAMED_PATH.test(path)) return defaultItemLabel(name);
  if (path.startsWith(EFFECT_PATH)) return EFFECT_PARAMETER_PATH.test(path) ? effectLabel(name) : name;
  return PROPERTY_LABELS.get(name) ?? name;
}

export function blendModeLabel(mode: string): string {
  return OPTION_LABELS.get(mode) ?? mode;
}

export function optionLabel(path: string, name: string): string {
  if (USER_NAMED_OPTIONS_PATH.test(path) && name !== NO_OPTION) return defaultItemLabel(name);
  const effectOption = path.startsWith(EFFECT_PATH) ? effectOptionLabel(name) : undefined;
  return effectOption ?? OPTION_LABELS.get(name) ?? defaultItemLabel(name);
}

export function propertyTerm(path: string, label: string): GlossaryId | null {
  if (path.startsWith(EFFECT_PATH) || USER_NAMED_PATH.test(path) || !EXPLAINABLE_LABELS.has(label)) return null;
  return glossaryIdFor(label) ?? null;
}
