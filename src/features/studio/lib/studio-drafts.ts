import { z } from "zod";
import type { StudioDraft } from "../types/studio-draft";
import { contextSchema, imageSchema, referenceSchema } from "./studio-schemas";

export const NEW_THREAD = "new";
export const EMPTY_DRAFT: StudioDraft = { text: "", files: [], images: [], media: [], notes: [], styles: [], layers: [], skills: [], fonts: [], plan: false, reference: null };

const STORAGE_KEY = "l8editor:studio-drafts";
const draftSchema = contextSchema.extend({ text: z.string(), files: z.array(z.string()), images: z.array(imageSchema), plan: z.boolean(), reference: referenceSchema.nullable().default(null) });

export function isEmptyDraft(draft: StudioDraft) {
  return !draft.text.trim() && !hasAttachments(draft);
}

export function hasAttachments(draft: StudioDraft) {
  return draft.reference !== null || [draft.files, draft.images, draft.media, draft.notes, draft.styles, draft.layers, draft.skills, draft.fonts].some((list) => list.length > 0);
}

export function readDrafts(): Record<string, StudioDraft> {
  try {
    const stored = z.record(z.string(), draftSchema).safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
    return stored.success ? stored.data : {};
  } catch { return {}; }
}

export function storeDrafts(drafts: Readonly<Record<string, StudioDraft>>) {
  const kept = Object.fromEntries(Object.entries(drafts).filter(([, draft]) => !isEmptyDraft(draft) || draft.plan));
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(kept)); }
  catch {
    const small = Object.fromEntries(Object.entries(kept).map(([id, draft]) => [id, { ...draft, images: [], reference: null }]));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(small)); } catch { return; }
  }
}
