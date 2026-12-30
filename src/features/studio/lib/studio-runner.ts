import { cancelAgentTurn } from "@/features/ai-chat/lib/ai-chat-client";
import { EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useRecordingStore } from "@/stores/recording-store";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioProblemKind } from "../types/studio-problem";
import type { StudioRun, StudioRunPhase } from "../types/studio-run";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioQueuedMessage } from "../types/studio-thread";
import { createApprovalInbox } from "./studio-approvals";
import { threadCard } from "./studio-card";
import { giveBack } from "./studio-give-back";
import { HELD_BACK, needsConsent } from "./studio-local-talk";
import { prepareMessage } from "./studio-prepare";
import { answerProblem, StudioFailure } from "./studio-problems";
import { confirmProvider } from "./studio-provider-check";
import { heldQueue, nextThread, plannedMessage } from "./studio-queue";
import { respondTo } from "./studio-respond";
import { without } from "./studio-state";

const CANCEL_AGAIN_MS = 1_000;
const UNSAVED = new Set<StudioProblemKind | undefined>(["save", "version"]);
export const STUDIO_BUSY = "Gerade läuft eine Antwort. Versuch es danach noch einmal.";

export function createRunner(desk: StudioDesk): StudioRunner {
  const { update, read, change, changeRun, report, tell, saveSoon } = desk;
  const approvals = createApprovalInbox(update, read, (thread) => tell("waiting", thread));
  let working: Promise<void> = Promise.resolve();
  let yieldingTo: string | null = null;

  function begin(thread: string, message: string | null, phase: StudioRunPhase, provider: StudioAiTarget | null) {
    const answer = crypto.randomUUID();
    const now = Date.now();
    yieldingTo = null;
    update((state) => ({
      run: { answer, thread, message, provider, phase, startedAt: now, stepStartedAt: now, workedUntil: null, stopping: false, progress: null, live: EMPTY_ANSWER },
      problems: without(state.problems, thread),
    }));
    const stillWanted = () => read().run?.answer === answer && read().run?.stopping === false && read().threads[thread] !== undefined;
    return { answer, stillWanted: () => stillWanted() && !useRecordingStore.getState().recording };
  }

  function end() {
    update({ run: null, approvals: [] });
    pump();
  }

  function holdQueue(id: string) {
    if (yieldingTo === id) return;
    change(id, ({ queue }) => ({ queue: heldQueue(queue, read().run?.message) }));
  }

  function takeBack(id: string, message: StudioQueuedMessage, startsProject: boolean) {
    const waits = useRecordingStore.getState().recording && !read().run?.stopping;
    if (waits) { saveSoon(id); return; }
    if (yieldingTo === null) {
      giveBack(desk, id, message, startsProject);
      if (!read().run?.stopping) holdQueue(id);
    } else if (yieldingTo !== id) change(id, ({ queue }) => ({ queue: queue.map((queued) => queued.id === message.id ? { ...queued, state: "stopped" } : queued) }));
    saveSoon(id);
  }

  function failMessage(id: string, message: StudioQueuedMessage, cause: unknown) {
    change(id, ({ queue }) => ({ queue: queue.map((queued) => queued.id === message.id ? { ...queued, state: "failed" } : queued) }));
    report(id, answerProblem(cause));
    holdQueue(id);
    saveSoon(id);
    tell("failed", id);
  }

  function settleThread(id: string) {
    const { watching, activeThreadId, problems, threads } = read();
    const thread = threads[id];
    if (!thread) return;
    const asks = threadCard(thread) !== null;
    if (UNSAVED.has(problems[id]?.kind)) holdQueue(id);
    if (watching && activeThreadId === id) return;
    change(id, () => ({ unread: true }));
    saveSoon(id);
    tell(problems[id] ? "failed" : asks ? "waiting" : "done", id);
  }

  function mayShare(id: string, provider: StudioAiTarget) {
    const thread = read().threads[id];
    if (thread && needsConsent(read(), thread, provider)) throw new StudioFailure("local", null, HELD_BACK);
  }

  async function work(id: string, message: StudioQueuedMessage, restarted: boolean, provider: StudioAiTarget) {
    const startsProject = read().threads[id]?.project === null;
    const { answer, stillWanted } = begin(id, message.id, "preparing", provider);
    change(id, ({ queue }) => ({ queue: [message, ...queue.filter((queued) => queued.id !== message.id)] }));
    try {
      mayShare(id, provider);
      await approvals.open();
      const context = await prepareMessage(desk, id, message, stillWanted);
      if (context !== null) await confirmProvider(provider);
      if (context === null || !stillWanted()) { takeBack(id, message, startsProject); return; }
      mayShare(id, provider);
      await respondTo(desk, answer, id, message, context, restarted, provider, { stop: () => stop(), hold: () => holdQueue(id) });
      settleThread(id);
    } catch (cause) { failMessage(id, message, cause); }
    finally { end(); }
  }

  function pump() {
    const state = read();
    if (state.run) return;
    const activity = useAiActivityStore.getState();
    const thread = nextThread(state);
    const message = thread && plannedMessage(thread);
    if (!thread || !message?.provider || !state.target || useRecordingStore.getState().recording) { activity.end("studio"); return; }
    if (activity.begin("studio")) working = work(thread.id, message, state.problems[thread.id]?.kind === "interrupted", message.provider);
  }

  function cancel({ answer, thread }: Pick<StudioRun, "answer" | "thread">) {
    const stillRunning = () => read().run?.answer === answer && read().run?.stopping === true;
    cancelAgentTurn(answer).then(
      () => { setTimeout(() => { if (stillRunning()) cancel({ answer, thread }); }, CANCEL_AGAIN_MS); },
      (cause: unknown) => {
        changeRun(answer, { stopping: false });
        report(thread, { kind: "answer", message: answerProblem(cause).message });
      },
    );
  }

  function stop(nextThreadId: string | null = null) {
    const { run } = read();
    if (!run || run.stopping || run.phase === "saving" || run.phase === "restoring") return;
    yieldingTo = nextThreadId;
    changeRun(run.answer, { stopping: true });
    holdQueue(run.thread);
    if (run.phase === "answering") cancel(run);
  }

  async function occupy(thread: string, task: (stillWanted: () => boolean) => Promise<void>) {
    if (read().run || !useAiActivityStore.getState().begin("studio")) return false;
    working = task(begin(thread, null, "restoring", null).stillWanted).finally(end);
    await working;
    return true;
  }

  useAiActivityStore.subscribe(({ owner }) => { if (owner === null) pump(); });
  useRecordingStore.subscribe(({ recording }) => { if (!recording) pump(); });

  return { pump, stop, occupy, settled: () => working.catch(() => undefined) };
}
