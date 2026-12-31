import type { StudioDesk } from "../types/studio-desk";
import type { StudioRead, StudioUpdate } from "../types/studio-state";
import { tellAway } from "./studio-away-notice";
import { saveStudioThread } from "./studio-client";
import { threadToSave } from "./studio-partial";
import { StudioFailure } from "./studio-problems";
import { runWith, withRun } from "./studio-runs";
import { isShown, without, withThread } from "./studio-state";
import { createThreadSaver } from "./studio-thread-saver";

const NOT_SAVED = "Der Chat konnte nicht gespeichert werden.";

export function createDesk(update: StudioUpdate, read: StudioRead, open: (thread: string) => void): StudioDesk {
  const report: StudioDesk["report"] = (id, problem) => update((state) => state.threads[id] ? { problems: { ...state.problems, [id]: problem } } : {});

  const save = createThreadSaver(async (id) => {
    const thread = threadToSave(read(), id);
    if (!thread) return;
    try { await saveStudioThread(thread); }
    catch (cause) {
      const failure = new StudioFailure("save", cause, NOT_SAVED);
      report(id, { kind: failure.kind, message: failure.message });
      throw failure;
    }
    if (read().problems[id]?.kind === "save") update((state) => ({ problems: without(state.problems, id) }));
  });

  return {
    update, read, report, save,
    saveSoon: (id) => { save(id).catch((cause: unknown) => console.error(NOT_SAVED, cause)); },
    change: (id, patch) => update((state) => {
      const thread = state.threads[id];
      return thread ? withThread(state, { ...thread, ...patch(thread) }) : {};
    }),
    changeRun: (answer, patch) => update((state) => {
      const run = runWith(state, answer);
      return run ? withRun(state, { ...run, ...patch }) : {};
    }),
    tell: (notice, id) => {
      const state = read();
      const thread = state.threads[id];
      if (thread && !(state.watching && isShown(state, id))) tellAway(notice, thread.title, () => open(id));
    },
  };
}
