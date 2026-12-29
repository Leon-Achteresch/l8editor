import { create } from "zustand";
import type { StudioDraftActions, StudioData, StudioThreadActions, StudioUpdate } from "../types/studio-state";
import { createDraftActions } from "./studio-draft-actions";
import { storeDrafts } from "./studio-drafts";
import { storeSettings } from "./studio-settings";
import { derivedData, initialStudioData } from "./studio-state";
import { createThreadActions } from "./studio-thread-actions";

type StudioStore = StudioData & StudioThreadActions & StudioDraftActions;

export const useStudioStore = create<StudioStore>()((set, get) => {
  const read = get as never;
  const update: StudioUpdate = (change) => set((state) => {
    const next = { ...state, ...(typeof change === "function" ? change(state as never) : change) };
    return { ...next, ...derivedData(next) };
  });
  return { ...initialStudioData(), ...createDraftActions(update, read), ...createThreadActions(update, read, () => {}) };
});

useStudioStore.subscribe((state, previous) => {
  if (state.drafts !== previous.drafts) storeDrafts(state.drafts);
  if (state.settings !== previous.settings) storeSettings(state.settings);
});
