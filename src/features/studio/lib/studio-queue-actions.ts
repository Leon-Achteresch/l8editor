import { invoke } from "@tauri-apps/api/core";
import { toast } from "@/lib/toast";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioQueueActions } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { EMPTY_DRAFT, isEmptyDraft } from "./studio-drafts";
import { answerMessage, continueMessage, draftMessage, joinedDraft, messageTitle, movedMessage, promotedQueue, resumedQueue, returnedDraft, sharedQueue, withoutFailed } from "./studio-queue";
import { threadCard } from "./studio-card";
import { asksBeforeSharing, HELD_BACK, staysOnDevice } from "./studio-local-talk";
import { SPEECH_NOTE } from "./studio-messages";
import { sameTarget } from "./studio-provider-check";
import { keepVersion } from "./studio-respond";
import { STUDIO_BUSY } from "./studio-runner";
import { runOf } from "./studio-runs";
import { newDraftKey, withActiveDraft, withDraft, without, withThread } from "./studio-state";

const NOT_READY = "Der Anbieter ist noch nicht bereit. Versuch es gleich noch einmal.";
const EXPIRED = "Die Rückfrage ist abgelaufen. Es wurde nichts ausgeführt.";

function newStudioThread(project: string | null, message: StudioQueuedMessage): StudioThread {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), project, title: messageTitle(message), createdAt: now, updatedAt: now, archived: false, unread: false, pinned: false, order: null, parent: null,
    transcript: { messages: [], pendingResults: [], local: false }, queue: [message], versions: [], answers: [],
  };
}

export function createQueueActions(desk: StudioDesk, runner: StudioRunner): StudioQueueActions {
  const { update, read, change, report, saveSoon } = desk;

  function active(id = read().activeThreadId) {
    return id === null ? null : read().threads[id] ?? null;
  }

  function activeRun() {
    return runOf(read(), read().activeThreadId);
  }

  function changeQueue(work: (queue: StudioQueuedMessage[]) => StudioQueuedMessage[], id = read().activeThreadId) {
    const thread = active(id);
    if (!thread) return;
    const queue = work(thread.queue);
    const failed = (messages: StudioQueuedMessage[]) => messages.some((message) => message.state === "failed");
    change(thread.id, () => ({ queue }));
    if (failed(thread.queue) && !failed(queue)) update((state) => ({ problems: without(state.problems, thread.id) }));
    saveSoon(thread.id);
    runner.pump();
  }

  function waitingMessage(id: string) {
    return activeRun()?.message === id ? null : active()?.queue.find((message) => message.id === id) ?? null;
  }

  function shownTarget() {
    const { target } = read();
    if (!target) toast.info(NOT_READY);
    return target;
  }

  function goOn(note = "", id = read().activeThreadId) {
    const thread = active(id);
    if (!thread || thread.queue.some((message) => message.kind !== "message" && message.state === "planned") || asksBeforeSharing(read(), thread)) return;
    const target = shownTarget();
    if (target) changeQueue((queue) => [continueMessage(note, target), ...queue.filter((message) => message.kind !== "continue")], thread.id);
  }

  function resume(without: (message: StudioQueuedMessage) => StudioQueuedMessage = (message) => message, id = read().activeThreadId) {
    const target = shownTarget();
    if (target) changeQueue((queue) => resumedQueue(queue.map(without), target), id);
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
      if (!thread || !target?.recipient) return;
      const { key } = target.recipient;
      update((state) => ({ shared: { ...state.shared, [thread.id]: { ...state.shared[thread.id], [key]: thread.transcript.messages.length } } }));
      changeQueue((queue) => sharedQueue(queue, target));
    },
    changeSettings: (patch) => update((state) => ({ settings: { ...state.settings, ...patch } })),
    send: () => {
      const { draft, target, activeThreadId, newThreadProject } = read();
      const known = active();
      if (isEmptyDraft(draft) || !target || (activeThreadId !== null && !known) || asksBeforeSharing(read(), known)) return false;
      const message = draftMessage(draft, target);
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
    moveQueued: (id, by) => changeQueue((queue) => movedMessage(queue, id, by, activeRun()?.message)),
    sendNow: (id) => {
      const thread = active();
      const message = waitingMessage(id);
      const target = message && thread ? shownTarget() : null;
      if (!message || !thread || !target) return;
      if (staysOnDevice(message, target)) {
        changeQueue((queue) => queue.map((queued) => queued.id === id ? { ...queued, state: "failed" } : queued));
        report(thread.id, { kind: "local", message: HELD_BACK });
        return;
      }
      changeQueue((queue) => promotedQueue(queue, id, target));
      void runner.makeRoom(thread.id);
    },
    resumeQueue: (id) => resume(undefined, id),
    sendWithoutFiles: () => {
      const broken = read().problems[read().activeThreadId ?? ""]?.files;
      resume((message) => message.state === "failed" ? { ...message, files: broken ? message.files.filter((file) => !broken.includes(file)) : [] } : message);
    },
    stop: () => runner.stop(read().activeThreadId),
    stopThread: async (id) => {
      runner.stop(id);
      await runner.settled(id);
    },
    retry: () => {
      const thread = active();
      if (!thread || activeRun()) return;
      const kind = read().problems[thread.id]?.kind;
      if (thread.queue.some((message) => message.state === "failed")) resume();
      else if (kind === "missing") update((state) => ({ problems: without(state.problems, thread.id) }));
      else if (kind === "save" || kind === "version") void saveAgain(thread.id);
      else goOn();
    },
    continueWithSpeech: (id) => goOn(SPEECH_NOTE, id),
    answerCard: (call, content) => {
      const thread = active();
      if (!thread || threadCard(thread)?.id !== call || thread.queue.some((message) => message.kind === "answer")) return;
      changeQueue((queue) => [answerMessage(call, content, read().target), ...queue]);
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
