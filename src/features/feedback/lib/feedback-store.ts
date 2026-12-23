import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import { OTHER_AREA } from "./areas";
import type { FeedbackState } from "../types/feedback-store";
import type { FeedbackDraft, StoredDraft } from "../types/feedback-draft";

const FORM_PREFIX = "form-";
const MAX_DRAFTS = 5;
export const EMPTY_DRAFT: FeedbackDraft = { kind: "bug", title: "", area: OTHER_AREA, description: "", steps: "", expected: "", actual: "" };

const storedSchema = z.object({
  id: z.string(),
  draft: z.object({ kind: z.enum(["bug", "idea"]), title: z.string(), area: z.string(), description: z.string(), steps: z.string(), expected: z.string(), actual: z.string() }),
  parts: z.array(z.object({ id: z.enum(["app", "system", "project", "errors", "crash"]), text: z.string(), included: z.boolean() })).nullable(),
  state: z.enum(["editing", "opened", "sent"]),
  url: z.string().nullable(),
  tried: z.object({ title: z.string(), body: z.string() }).nullable(),
  submission: z.string(),
  edited: z.boolean(),
});
const persistedSchema = z.object({ drafts: z.array(storedSchema) });

function fresh(id: string, draft = EMPTY_DRAFT): StoredDraft {
  return { id, submission: crypto.randomUUID(), draft, parts: null, state: "editing", url: null, tried: null, edited: false };
}

function isOpenForm(stored: StoredDraft) {
  return stored.id.startsWith(FORM_PREFIX) && stored.state === "editing";
}

function formIdFor(drafts: StoredDraft[]) {
  return drafts.findLast(isOpenForm)?.id ?? `${FORM_PREFIX}${crypto.randomUUID()}`;
}

function pruned(drafts: StoredDraft[]) {
  const excess = drafts.length + 1 - MAX_DRAFTS;
  if (excess <= 0) return drafts;
  const oldest = [...drafts.filter((stored) => stored.state !== "editing" || !hasContent(stored)), ...drafts.filter((stored) => stored.state === "editing" && hasContent(stored))].slice(0, excess);
  return drafts.filter((stored) => !oldest.includes(stored));
}

export function hasContent({ draft }: StoredDraft) {
  return [draft.title, draft.description, draft.steps, draft.expected, draft.actual].some((text) => text.trim());
}

function withDraft(drafts: StoredDraft[], id: string, change: (stored: StoredDraft) => StoredDraft) {
  const known = drafts.find((stored) => stored.id === id);
  const changed = change(known ?? fresh(id));
  return known ? drafts.map((stored) => stored === known ? changed : stored) : [...pruned(drafts), changed];
}

export const useFeedbackStore = create<FeedbackState>()(persist((set) => ({
  drafts: [],
  formId: null,
  request: null,
  screenshots: {},
  sendingId: null,
  start: (request) => set(({ drafts }) => ({
    request,
    formId: request.withoutAi ? formIdFor(drafts) : null,
    drafts: drafts.map((stored) => isOpenForm(stored) && request.error ? { ...stored, parts: stored.parts?.filter((part) => part.id !== "errors") ?? null } : stored),
  })),
  endRequest: () => set({ request: null }),
  openForm: (id) => set(({ drafts }) => ({ formId: id ?? formIdFor(drafts) })),
  closeForm: () => set({ formId: null, request: null }),
  adopt: (id, draft) => set((state) => state.drafts.some((stored) => stored.id === id) ? state : { drafts: withDraft(state.drafts, id, (stored) => ({ ...stored, draft })) }),
  edit: (id, patch) => set(({ drafts }) => ({ drafts: withDraft(drafts, id, (stored) => ({ ...stored, draft: { ...stored.draft, ...patch }, edited: true })) })),
  setParts: (id, parts) => set(({ drafts }) => ({ drafts: withDraft(drafts, id, (stored) => ({ ...stored, parts })) })),
  setScreenshot: (id, image) => set(({ screenshots }) => {
    const { [id]: _, ...others } = screenshots;
    return { screenshots: image ? { ...others, [id]: image } : others };
  }),
  update: (id, patch) => set(({ drafts }) => ({ drafts: withDraft(drafts, id, (stored) => ({ ...stored, ...patch })) })),
  setSending: (sendingId) => set({ sendingId }),
  remove: (id) => set(({ drafts, screenshots }) => {
    const { [id]: _, ...others } = screenshots;
    return { drafts: drafts.filter((stored) => stored.id !== id), screenshots: others };
  }),
}), {
  name: "l8editor:feedback",
  version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ drafts }) => ({ drafts }),
  merge: (persisted, current) => {
    const known = persistedSchema.safeParse(persisted);
    return { ...current, ...(known.success ? known.data : {}) };
  },
}));
