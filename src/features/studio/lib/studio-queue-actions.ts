import { invoke } from "@tauri-apps/api/core";
import { toast } from "@/lib/toast";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioQueueActions } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { EMPTY_DRAFT, isEmptyDraft } from "./studio-drafts";
import { answerMessage, continueMessage, draftMessage, joinedDraft, messageTitle, movedMessage, promotedQueue, resumedQueue, returnedDraft, withoutFailed } from "./studio-queue";
import { threadCard } from "./studio-card";
import { asksBeforeSharing } from "./studio-local-talk";
import { SPEECH_NOTE } from "./studio-messages";
import { keepVersion } from "./studio-respond";
import { STUDIO_BUSY } from "./studio-runner";
import { newDraftKey, withActiveDraft, withDraft, without, withThread } from "./studio-state";

const EXPIRED = "Die Rückfrage ist abgelaufen. Es wurde nichts ausgeführt.";

function newStudioThread(project: string | null, message: StudioQueuedMessage): StudioThread {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), project, title: messageTitle(message), createdAt: now, updatedAt: now, archived: false, unread: false,
    transcript: { messages: [], pendingResults: [], local: false }, queue: [message], versions: [], answers: [],
  };
}

function sameTarget(left: StudioAiTarget | null, right: StudioAiTarget | null) {
  return left?.profile === right?.profile && left?.model === right?.model && left?.local === right?.local && left?.recipient === right?.recipient;
}

export function createQueueActions(desk: StudioDesk, runner: StudioRunner): StudioQueueActions {
  const { update, read, change, saveSoon } = desk;

  function active() {
    const { threads, activeThreadId } = read();
    return activeThreadId === null ? null : threads[activeThreadId] ?? null;
  }

  function changeQueue(work: (queue: StudioQueuedMessage[]) => StudioQueuedMessage[]) {
    const thread = active();
    if (!thread) return;
    const queue = work(thread.queue);
    const failed = (messages: StudioQueuedMessage[]) => messages.some((message) => message.state === "failed");
    change(thread.id, () => ({ queue }));
    if (failed(thread.queue) && !failed(queue)) update((state) => ({ problems: without(state.problems, thread.id) }));
    saveSoon(thread.id);
    runner.pump();
  }

  function waitingMessage(id: string) {
    return read().run?.message === id ? null : active()?.queue.find((message) => message.id === id) ?? null;
  }

  function goOn(note = "") {
    if (active()?.queue.some((message) => message.kind !== "message" && message.state === "planned")) return;
    changeQueue((queue) => [continueMessage(note), ...queue.filter((message) => message.kind !== "continue")]);
  }

  async function saveAgain(id: string) {
    const started = await runner.occupy(id, async () => {
      await desk.save(id).catch(() => undefined);
      await keepVersion(desk, id, read().threads[id]?.transcript.messages.length ?? 0);
    });
    if (!started) toast.info(STUDIO_BUSY);
  }

  return {
    setTarget: (target) => {
      if (sameTarget(read().target, target)) return;
      update({ target });
      runner.pump();
    },
    shareTalk: () => {
      const thread = active();
      const { target } = read();
      if (!thread || !target) return;
      update((state) => ({ shared: { ...state.shared, [thread.id]: target.recipient } }));
      if (thread.queue.some((message) => message.state === "failed")) changeQueue(resumedQueue);
    },
    changeSettings: (patch) => update((state) => ({ settings: { ...state.settings, ...patch } })),
    send: () => {
      const { draft, target, activeThreadId, newThreadProject } = read();
      const known = active();
      if (isEmptyDraft(draft) || !target || (activeThreadId !== null && !known) || asksBeforeSharing(read(), known)) return false;
      const message = draftMessage(draft);
      const thread = known ? { ...known, queue: [...known.queue, message], updatedAt: Date.now() } : newStudioThread(newThreadProject, message);
      update((state) => ({
        ...withThread(state, thread), ...withActiveDraft(state, EMPTY_DRAFT),
        activeThreadId: thread.id, newThreadProject: null, problems: without(state.problems, thread.id),
      }));
      saveSoon(thread.id);
      runner.pump();
      return true;
    },
    editQueued: (id) => {
      const message = waitingMessage(id);
      if (!message) return;
      update((state) => withActiveDraft(state, returnedDraft(message, state.draft)));
      changeQueue((queue) => queue.filter((queued) => queued.id !== id));
    },
    removeQueued: (id) => {
      if (waitingMessage(id)) changeQueue((queue) => queue.filter((queued) => queued.id !== id));
    },
    moveQueued: (id, by) => changeQueue((queue) => movedMessage(queue, id, by, read().run?.message)),
    sendNow: (id) => {
      const thread = active();
      if (!waitingMessage(id) || !thread) return;
      runner.stop(thread.id);
      changeQueue((queue) => promotedQueue(queue, id, read().run?.message));
    },
    resumeQueue: () => changeQueue(resumedQueue),
    sendWithoutFiles: () => changeQueue((queue) => resumedQueue(queue.map((message) => message.state === "failed" ? { ...message, files: [] } : message))),
    stop: () => runner.stop(),
    retry: () => {
      const thread = active();
      if (!thread || read().run?.thread === thread.id) return;
      const kind = read().problems[thread.id]?.kind;
      if (thread.queue.some((message) => message.state === "failed")) changeQueue(resumedQueue);
      else if (kind === "save" || kind === "version") void saveAgain(thread.id);
      else goOn();
    },
    continueWithSpeech: () => goOn(SPEECH_NOTE),
    answerCard: (call, content) => {
      const thread = active();
      if (!thread || threadCard(thread)?.id !== call || thread.queue.some((message) => message.kind === "answer")) return;
      changeQueue((queue) => [answerMessage(call, content), ...queue]);
    },
    answerApproval: (id, approve) => {
      if (!read().approvals.some((approval) => approval.request.id === id)) return;
      update((state) => ({ approvals: state.approvals.filter((approval) => approval.request.id !== id) }));
      invoke<boolean>("ai_confirm", { id, approve }).then(
        (delivered) => { if (approve && !delivered) toast.error(EXPIRED); },
        (cause: unknown) => { console.error("Die Antwort auf die Rückfrage ist nicht angekommen.", cause); toast.error(EXPIRED); },
      );
    },
    dismissProblem: () => update((state) => ({ problems: without(state.problems, state.activeThreadId ?? "") })),
    continueInNewThread: () => update((state) => {
      const thread = state.activeThreadId === null ? undefined : state.threads[state.activeThreadId];
      if (!thread) return {};
      const key = newDraftKey(thread.project);
      const { thread: kept, draft: returned } = withoutFailed(thread, state.draft);
      const draft = joinedDraft(returned, state.drafts[key] ?? EMPTY_DRAFT);
      return {
        ...withThread(state, kept), problems: without(state.problems, thread.id),
        activeThreadId: null, newThreadProject: thread.project, draft,
        drafts: without(withDraft(state, key, draft).drafts, thread.id),
      };
    }),
  };
}
