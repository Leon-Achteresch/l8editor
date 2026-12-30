import { cancelAgentTurn } from "@/features/ai-chat/lib/ai-chat-client";
import { EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { useRecordingStore } from "@/stores/recording-store";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioProblemKind } from "../types/studio-problem";
import type { StudioRun, StudioRunPhase } from "../types/studio-run";
import type { StudioRunner } from "../types/studio-runner";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import type { StudioTurnPlace } from "../types/studio-turn";
import { createApprovalInbox } from "./studio-approvals";
import { createBackgroundInbox } from "./studio-background-inbox";
import { threadCard } from "./studio-card";
import { createChildInbox } from "./studio-child-inbox";
import { studioCapacity } from "./studio-client";
import { giveBack } from "./studio-give-back";
import { samePath } from "./studio-lists";
import { HELD_BACK, needsConsent } from "./studio-local-talk";
import { prepareInBackground, prepareMessage } from "./studio-prepare";
import { answerProblem, isCancelled, isRefusal, StudioFailure } from "./studio-problems";
import { dropUnusedProject } from "./studio-project-open";
import { confirmProvider } from "./studio-provider-check";
import { heldQueue, nextThread, plannedMessage, projectIsBusy, promotedFirst } from "./studio-queue";
import { respondTo } from "./studio-respond";
import { ownAnswers, runOf, runWith, withoutRun, withRun } from "./studio-runs";
import { isShown, without } from "./studio-state";

const CANCEL_AGAIN_MS = 1_000;
const REFUSED_REST_MS = 3_000;
const ASK_AGAIN_MS = 10_000;
const UNSAVED = new Set<StudioProblemKind | undefined>(["save", "version"]);
export const STUDIO_BUSY = "Gerade läuft eine Antwort. Versuch es danach noch einmal.";

export function createRunner(desk: StudioDesk): StudioRunner {
  const { update, read, change, changeRun, report, tell, saveSoon } = desk;
  const children = createChildInbox(desk);
  const inboxes = [createApprovalInbox(update, read, (thread) => tell("waiting", thread)), createBackgroundInbox(desk), children.open];
  const working = new Map<string, Promise<void>>();
  const yielding = new Map<string, string>();
  const resting = new Set<string>();
  let spreading: Promise<void> | null = null;
  let askAgain: ReturnType<typeof setTimeout> | null = null;

  function begin(thread: string, message: string | null, phase: StudioRunPhase, provider: StudioAiTarget | null, place: StudioTurnPlace) {
    const answer = crypto.randomUUID();
    const now = Date.now();
    update((state) => ({
      ...withRun(state, { answer, thread, place, message, provider, phase, startedAt: now, stepStartedAt: now, workedUntil: null, stopping: false, engine: null, progress: null, live: EMPTY_ANSWER }),
      problems: without(state.problems, thread),
    }));
    const stillWanted = () => runWith(read(), answer)?.stopping === false && read().threads[thread] !== undefined;
    return { answer, stillWanted: () => stillWanted() && (place === "background" || !useRecordingStore.getState().recording) };
  }

  function end(thread: string, answer: string) {
    children.endAll(thread);
    yielding.delete(answer);
    working.delete(thread);
    update((state) => {
      const run = runWith(state, answer);
      return { ...(run ? withoutRun(state, run) : {}), approvals: state.approvals.filter((approval) => approval.thread !== thread) };
    });
    pump();
  }

  function holdQueue(id: string) {
    const run = runOf(read(), id);
    if (run && yielding.get(run.answer) === id) return;
    change(id, ({ queue }) => ({ queue: heldQueue(queue, run?.message) }));
  }

  function takeBack(id: string, message: StudioQueuedMessage, startsProject: boolean, answer: string) {
    const stopping = runWith(read(), answer)?.stopping === true;
    const next = yielding.get(answer);
    if (useRecordingStore.getState().recording && !stopping) { saveSoon(id); return; }
    if (next === undefined) {
      giveBack(desk, id, message, startsProject);
      if (!stopping) holdQueue(id);
    } else change(id, ({ queue }) => ({ queue: next === id ? promotedFirst(queue) : queue.map((queued) => queued.id === message.id ? { ...queued, state: "stopped" } : queued) }));
    saveSoon(id);
  }

  function waitAgain(id: string) {
    resting.add(id);
    setTimeout(() => { resting.delete(id); pump(); }, REFUSED_REST_MS);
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
    const state = read();
    const thread = state.threads[id];
    if (!thread) return;
    const problem = state.problems[id];
    if (UNSAVED.has(problem?.kind)) holdQueue(id);
    if (state.watching && isShown(state, id)) return;
    change(id, () => ({ unread: true }));
    saveSoon(id);
    tell(problem ? "failed" : threadCard(thread) !== null ? "waiting" : "done", id);
  }

  function mayShare(id: string, provider: StudioAiTarget) {
    const thread = read().threads[id];
    if (thread && needsConsent(read(), thread, provider)) throw new StudioFailure("local", null, HELD_BACK);
  }

  async function work({ id, problem }: { id: string; problem: StudioProblemKind | undefined }, message: StudioQueuedMessage, provider: StudioAiTarget, place: StudioTurnPlace) {
    const startsProject = read().threads[id]?.project === null;
    const { answer, stillWanted } = begin(id, message.id, "preparing", provider, place);
    change(id, ({ queue }) => ({ queue: [message, ...queue.filter((queued) => queued.id !== message.id)] }));
    try {
      mayShare(id, provider);
      for (const open of inboxes) await open();
      const context = await (place === "background" ? prepareInBackground : prepareMessage)(desk, id, message, stillWanted);
      if (context !== null) await confirmProvider(provider);
      if (context === null || !stillWanted()) { takeBack(id, message, startsProject, answer); return; }
      mayShare(id, provider);
      await respondTo(desk, answer, id, message, context, problem === "interrupted", provider, place, { stop: () => stop(id), hold: () => holdQueue(id) });
      settleThread(id);
    } catch (cause) {
      if (startsProject && place === "background") await dropUnusedProject(desk, id);
      if (isCancelled(cause)) takeBack(id, message, startsProject, answer);
      else if (isRefusal(cause)) waitAgain(id);
      else failMessage(id, message, cause);
    }
    finally { end(id, answer); }
  }

  function start(thread: StudioThread, message: StudioQueuedMessage, provider: StudioAiTarget, place: StudioTurnPlace) {
    working.set(thread.id, work({ id: thread.id, problem: read().problems[thread.id]?.kind }, message, provider, place));
  }

  function waiting() {
    const state = read();
    const thread = state.target && !useRecordingStore.getState().recording ? nextThread(state, resting) : null;
    const message = thread && plannedMessage(thread);
    return thread && message?.provider ? { thread, message, provider: message.provider } : null;
  }

  function pump() {
    const activity = useAiActivityStore.getState();
    if (read().run === null) {
      const next = waiting();
      if (!next) activity.end("studio");
      else if (activity.begin("studio")) start(next.thread, next.message, next.provider, "app");
    }
    void spread();
  }

  function mayLeaveApp() {
    const next = waiting();
    const appIsTaken = read().run !== null || useAiActivityStore.getState().owner === "chat";
    const openInApp = next?.thread.project != null && samePath(next.thread.project, useProjectStore.getState().path);
    return appIsTaken && !openInApp ? next : null;
  }

  async function startBeside() {
    while (mayLeaveApp()) {
      const capacity = await studioCapacity().catch((cause: unknown) => { console.error("Weitere Antworten lassen sich gerade nicht starten.", cause); return null; });
      const next = mayLeaveApp();
      if (!next) return;
      update({ shortOfMemory: capacity !== null && !capacity.mayStart && capacity.running < capacity.most });
      if (!capacity?.mayStart || ownAnswers(read()).length >= capacity.most) { askAgain ??= setTimeout(() => { askAgain = null; void spread(); }, ASK_AGAIN_MS); return; }
      start(next.thread, next.message, next.provider, "background");
    }
  }

  async function spread() {
    if (!spreading && !mayLeaveApp()) return;
    spreading ??= startBeside().finally(() => { spreading = null; });
    await spreading;
  }

  function cancel({ answer, thread }: Pick<StudioRun, "answer" | "thread">) {
    const stillRunning = () => runWith(read(), answer)?.stopping === true;
    cancelAgentTurn(answer).then(
      () => { setTimeout(() => { if (stillRunning()) cancel({ answer, thread }); }, CANCEL_AGAIN_MS); },
      (cause: unknown) => {
        changeRun(answer, { stopping: false });
        report(thread, { kind: "answer", message: answerProblem(cause).message });
      },
    );
  }

  function halt(run: StudioRun | null, next: string | null) {
    if (!run || run.stopping || run.phase === "saving" || run.phase === "restoring") return;
    if (next !== null) yielding.set(run.answer, next);
    changeRun(run.answer, { stopping: true });
    holdQueue(run.thread);
    if (run.phase === "answering") cancel(run);
  }

  function stop(thread: string | null) {
    halt(runOf(read(), thread), null);
  }

  async function makeRoom(thread: string) {
    const own = runOf(read(), thread);
    if (own) { halt(own, thread); return; }
    await spread();
    const state = read();
    if (runOf(state, thread)) return;
    const project = state.threads[thread]?.project ?? null;
    const inTheWay = projectIsBusy(state, project) ? ownAnswers(state).find((run) => samePath(state.threads[run.thread]?.project ?? null, project)) : state.run;
    halt(inTheWay ?? null, thread);
  }

  async function occupy(thread: string, task: (stillWanted: () => boolean) => Promise<void>) {
    const state = read();
    if (state.run || runOf(state, thread) || projectIsBusy(state, state.threads[thread]?.project ?? null) || !useAiActivityStore.getState().begin("studio")) return false;
    const { answer, stillWanted } = begin(thread, null, "restoring", null, "app");
    const occupied = task(stillWanted).finally(() => end(thread, answer));
    working.set(thread, occupied);
    await occupied;
    return true;
  }

  useAiActivityStore.subscribe(({ owner }, previous) => { if (owner !== previous.owner && owner !== "studio") pump(); });
  useProjectStore.subscribe(({ path }, previous) => { if (path !== previous.path) void spread(); });
  useRecordingStore.subscribe(({ recording }) => { if (!recording) pump(); });

  return { pump, stop, makeRoom, occupy, settled: async (thread) => { await working.get(thread)?.catch(() => undefined); } };
}
