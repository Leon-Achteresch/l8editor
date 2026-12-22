import type { GlossaryEntry, GlossaryId } from "../types/glossary";
import entries from "./glossary.json";

export const GLOSSARY: Record<GlossaryId, GlossaryEntry> = entries;

export function isGlossaryId(value: unknown): value is GlossaryId {
  return typeof value === "string" && Object.hasOwn(GLOSSARY, value);
}

export const GLOSSARY_IDS = Object.keys(GLOSSARY).filter(isGlossaryId);

const UNIT_SUFFIX = /\s*\([^)]*\)$/;
const IDS_BY_LABEL = new Map<string, GlossaryId>();
for (const names of [
  (entry: GlossaryEntry) => [entry.term],
  (entry: GlossaryEntry) => [entry.english, ...entry.keywords],
]) {
  for (const id of GLOSSARY_IDS) {
    for (const name of names(GLOSSARY[id])) {
      const label = name.toLowerCase();
      if (!IDS_BY_LABEL.has(label)) IDS_BY_LABEL.set(label, id);
    }
  }
}

export function glossaryIdFor(label: string): GlossaryId | undefined {
  return IDS_BY_LABEL.get(label.replace(UNIT_SUFFIX, "").trim().toLowerCase());
}
