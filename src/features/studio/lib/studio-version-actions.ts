import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioVersionActions } from "../types/studio-state";
import type { StudioVersion } from "../types/studio-thread";
import { recordingBlocks } from "../shell/lib/leave-workspace";
import { forkStudioThread, restoreStudioVersion } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { noted, restoredNote } from "./studio-messages";
import { openStudioProject } from "./studio-project-open";
import { STUDIO_BUSY } from "./studio-runner";
import { withThread } from "./studio-state";

const VARIANT = / \(Variante(?: \d+)?\)$/;

function withVersion(versions: StudioVersion[], version: StudioVersion) {
  return versions.some((known) => known.id === version.id) ? versions : [...versions, version];
}

export function createVersionActions(desk: StudioDesk, runner: StudioRunner): StudioVersionActions {
  const { update, read, change, saveSoon } = desk;

  function active() {
    const { threads, activeThreadId } = read();
    return activeThreadId === null ? null : threads[activeThreadId] ?? null;
  }

  function variantTitle(title: string) {
    const base = title.replace(VARIANT, "");
    const titles = new Set(read().projects.flatMap((project) => project.threads.map((thread) => thread.title)));
    let count = 1;
    let name = `${base} (Variante)`;
    while (titles.has(name)) { count += 1; name = `${base} (Variante ${count})`; }
    return name;
  }

  return {
    restoreVersion: async (id) => {
      const thread = active();
      const wanted = thread?.versions.find((version) => version.id === id);
      if (!thread || !wanted || recordingBlocks()) return;
      try {
        const started = await runner.occupy(thread.id, async (stillWanted) => {
          const path = await openStudioProject(thread.project, thread.title, stillWanted);
          if (recordingBlocks() || path === null) return;
          const safety = await restoreStudioVersion(thread.id, id);
          change(thread.id, (latest) => ({ versions: withVersion(latest.versions, safety), transcript: noted(latest, restoredNote(wanted.number)), updatedAt: Date.now() }));
          saveSoon(thread.id);
        });
        if (!started) toast.info(STUDIO_BUSY);
      } catch (cause) { toast.error(errorMessage(cause, "Die Version konnte nicht zurückgeholt werden.")); }
    },
    forkVersion: async (id) => {
      const thread = active();
      if (!thread || recordingBlocks()) return;
      try {
        const fork = await forkStudioThread(thread.id, id, variantTitle(thread.title));
        update((state) => ({ ...withThread(state, fork), activeThreadId: fork.id, newThreadProject: null, loadError: null, draft: state.drafts[fork.id] ?? EMPTY_DRAFT }));
      } catch (cause) { toast.error(errorMessage(cause, "Die Variante konnte nicht angelegt werden.")); }
    },
  };
}
