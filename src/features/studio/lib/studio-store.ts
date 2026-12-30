import { create } from "zustand";
import type { StudioState, StudioUpdate } from "../types/studio-state";
import { createDesk } from "./studio-desk";
import { createDraftActions } from "./studio-draft-actions";
import { keepDraftsStored } from "./studio-draft-saver";
import { createQueueActions } from "./studio-queue-actions";
import { createRunner } from "./studio-runner";
import { storeSettings } from "./studio-settings";
import { derivedData, initialStudioData } from "./studio-state";
import { createThreadActions } from "./studio-thread-actions";
import { createVersionActions } from "./studio-version-actions";

export const useStudioStore = create<StudioState>()((set, get) => {
  const update: StudioUpdate = (change) => set((state) => {
    const next = { ...state, ...(typeof change === "function" ? change(state) : change) };
    return { ...next, ...derivedData(next) };
  });
  const desk = createDesk(update, get, (thread) => void get().openThread(thread));
  const runner = createRunner(desk);
  const abandon = async (thread: string) => {
    runner.stop(thread);
    await runner.settled(thread);
  };
  return {
    ...initialStudioData(),
    ...createDraftActions(update),
    ...createThreadActions(update, get, abandon),
    ...createQueueActions(desk, runner),
    ...createVersionActions(desk, runner, (id) => get().readThread(id)),
  };
});

keepDraftsStored(useStudioStore);

useStudioStore.subscribe((state, previous) => {
  if (state.settings !== previous.settings) storeSettings(state.settings);
});
