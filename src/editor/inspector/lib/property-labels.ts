import { glossaryIdFor } from "@/components/glossary/lib/glossary";
import type { GlossaryId } from "@/components/glossary/types/glossary";
import optionLabels from "./option-labels.json";
import labels from "./property-labels.json";

const EFFECT_PATH = "effects/";
const NO_OPTION = "None";
const EFFECT_PARAMETER_PATH = /^effects\/[^/]+\/./;
const USER_NAMED_PATH = /(?:^|\/)(?:contents|masks|animators|selectors|motionTrackers|tracker)(?:#\d+)?\/[^/]+$/;
const USER_NAMED_OPTIONS_PATH = /^essential\/|(?:pathOptions\/path|geometryOptions\/animation|\/menu)$/;
const NUMBERED_NAME = /^(.+) (\d+)$/;

export const PROPERTY_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(labels.properties));
const EFFECT_PARAMETER_LABELS: ReadonlyMap<string, string> = new Map([...PROPERTY_LABELS, ...Object.entries(labels.effects)]);
const DEFAULT_ITEM_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(labels.items));
const OPTION_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(optionLabels.properties));
const EFFECT_OPTION_LABELS: ReadonlyMap<string, string> = new Map([...OPTION_LABELS, ...Object.entries(optionLabels.effects)]);
const EXPLAINABLE_LABELS: ReadonlySet<string> = new Set(PROPERTY_LABELS.values());

function defaultItemLabel(name: string): string {
  const [, base = "", number = ""] = NUMBERED_NAME.exec(name) ?? [];
  const label = DEFAULT_ITEM_LABELS.get(base);
  return label ? `${label} ${number}` : name;
}

export function propertyLabel(path: string, name: string): string {
  if (USER_NAMED_PATH.test(path)) return defaultItemLabel(name);
  if (path.startsWith(EFFECT_PATH)) return EFFECT_PARAMETER_PATH.test(path) ? EFFECT_PARAMETER_LABELS.get(name) ?? name : name;
  return PROPERTY_LABELS.get(name) ?? name;
}

export function blendModeLabel(mode: string): string {
  return OPTION_LABELS.get(mode) ?? mode;
}

export function optionLabel(path: string, name: string): string {
  if (USER_NAMED_OPTIONS_PATH.test(path) && name !== NO_OPTION) return defaultItemLabel(name);
  return (path.startsWith(EFFECT_PATH) ? EFFECT_OPTION_LABELS : OPTION_LABELS).get(name) ?? defaultItemLabel(name);
}

export function propertyTerm(path: string, label: string): GlossaryId | null {
  if (path.startsWith(EFFECT_PATH) || USER_NAMED_PATH.test(path) || !EXPLAINABLE_LABELS.has(label)) return null;
  return glossaryIdFor(label) ?? null;
}
