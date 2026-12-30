import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioVersionActions } from "../types/studio-state";
import type { StudioThread, StudioVersion } from "../types/studio-thread";
import { recordingBlocks } from "../shell/lib/leave-workspace";
import { forkStudioThread, restoreStudioVersion } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { StudioFailure } from "./studio-problems";
import { noted, restoredNote } from "./studio-messages";
import { openStudioProject } from "./studio-project-open";
import { withoutFailed } from "./studio-queue";
import { STUDIO_BUSY } from "./studio-runner";
import { withDraft, without, withThread } from "./studio-state";

const VARIANT = / \(Variante(?: \d+)?\)$/;

function withVersion(versions: StudioVersion[], version: StudioVersion) {
  return versions.some((known) => known.id === version.id) ? versions : [...versions, version];
}

const NO_VERSION = "Dieser Chat hat noch keine Version.";

export function createVersionActions(desk: StudioDesk, runner: StudioRunner, readThread: (id: string) => Promise<StudioThread | null>): StudioVersionActions {
  const { update, read, change, report, saveSoon } = desk;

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

  function moveFailed(id: string, fork: StudioThread) {
    update((state) => {
      const thread = state.threads[id];
      if (!thread) return {};
      const { thread: kept, draft } = withoutFailed(thread, EMPTY_DRAFT);
      return { ...withThread(state, kept), ...withDraft(state, fork.id, draft), problems: without(state.problems, id) };
    });
    saveSoon(id);
  }

  async function forkFrom(thread: StudioThread, version: string) {
    if (recordingBlocks()) return;
    try {
      const fork = await forkStudioThread(thread.id, version, variantTitle(thread.title));
      if (read().problems[thread.id]?.kind === "missing") moveFailed(thread.id, fork);
      update((state) => ({ ...withThread(state, fork), activeThreadId: fork.id, newThreadProject: null, loadError: null, draft: state.drafts[fork.id] ?? EMPTY_DRAFT }));
    } catch (cause) { toast.error(errorMessage(cause, "Die Variante konnte nicht angelegt werden.")); }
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
      } catch (cause) {
        if (cause instanceof StudioFailure && cause.kind === "missing") report(thread.id, { kind: cause.kind, message: cause.message });
        else toast.error(errorMessage(cause, "Die Version konnte nicht zurückgeholt werden."));
      }
    },
    forkVersion: async (id) => {
      const thread = active();
      if (thread) await forkFrom(thread, id);
    },
    forkThread: async (id) => {
      const thread = await readThread(id);
      const version = thread?.versions.at(-1);
      if (thread && version) await forkFrom(thread, version.id);
      else if (thread) toast.info(NO_VERSION);
    },
  };
}
