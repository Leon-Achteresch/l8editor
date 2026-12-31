import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { CANCELLED } from "@/features/ai-chat/lib/chat-notes";
import { historyAfter } from "@/features/ai-chat/lib/finished-turn";
import { applyTurnEvent, EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import type { Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioContext } from "../types/studio-context";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioOutcome } from "../types/studio-outcome";
import type { StudioEvent, StudioRunControl } from "../types/studio-run";
import type { StudioTurnPlace } from "../types/studio-turn";
import type { StudioQueuedMessage, StudioVersion } from "../types/studio-thread";
import { threadCard } from "./studio-card";
import { createStudioVersion, loadStudioThread, sendStudioTurn } from "./studio-client";
import { createEventBuffer } from "./studio-event-buffer";
import { askedMessages, withoutLooseEnds } from "./studio-messages";
import { withLiveAnswer } from "./studio-partial";
import { answerProblem, backgroundFailure, isRefusal } from "./studio-problems";
import { watchStudioProject } from "./studio-project-watch";
import { runWith, withRun } from "./studio-runs";
import { useStudioStyles } from "./studio-styles-store";
import { hasAutomaticTitle, suggestedTitle } from "./studio-title";
import { SAVE_STYLE_TOOL } from "./studio-tools";

const SAVE_EVERY_MS = 3_000;
const PROJECT_REPLACED = "Ein anderes Projekt wurde geöffnet. Die Antwort wurde angehalten.";
const VERSION_FAILED = "Das Projekt konnte nicht gespeichert werden.";

export function showEvents({ update }: StudioDesk, answer: string, events: StudioEvent[]) {
  update((state) => {
    const run = runWith(state, answer);
    if (!run) return {};
    const now = Date.now();
    const turned = events.filter((event) => event.type !== "progress");
    const stepped = turned.some((event) => event.type !== "text");
    const worked = turned.some((event) => event.type === "result");
    const last = events.at(-1);
    return withRun(state, {
      ...run, live: turned.reduce(applyTurnEvent, run.live), progress: last?.type === "progress" ? last : stepped ? null : run.progress,
      stepStartedAt: stepped ? now : run.stepStartedAt, workedUntil: worked ? now : run.workedUntil,
    });
  });
}

function nameThread(desk: StudioDesk, id: string, events: StudioEvent[]) {
  const title = suggestedTitle(events.flatMap((event) => event.type === "message" ? [event.message] : []));
  if (title) desk.change(id, (thread) => hasAutomaticTitle(thread) ? { title } : {});
}

async function ask(desk: StudioDesk, answer: string, id: string, asked: Transcript, { plan, files }: Pick<StudioQueuedMessage, "plan" | "files">, place: StudioTurnPlace, target: StudioAiTarget): Promise<StudioOutcome> {
  const buffer = createEventBuffer((events) => { showEvents(desk, answer, events); nameThread(desk, id, events); });
  const saving = setInterval(() => desk.saveSoon(id), SAVE_EVERY_MS);
  try { return { turn: await sendStudioTurn(answer, target, asked.messages, { thread: id, place, files: place === "background" ? files : [], ...desk.read().settings, plan, address: target.address, recipient: target.recipient?.key ?? null }, buffer.push) }; }
  catch (cause) { return { cause }; }
  finally { clearInterval(saving); buffer.close(); }
}

async function keptMeanwhile(id: string, known: StudioVersion[], newest: StudioVersion): Promise<StudioVersion[]> {
  const shown = new Set([...known, newest].map((version) => version.id));
  if (newest.number === (known.at(-1)?.number ?? -1) + 1) return [];
  try { return (await loadStudioThread(id)).versions.filter((version) => !shown.has(version.id)); }
  catch (cause) { console.error("Die übrigen Versionen konnten nicht gelesen werden.", cause); return []; }
}

async function addVersion({ read, change }: StudioDesk, id: string, version: StudioVersion) {
  const kept = await keptMeanwhile(id, read().threads[id]?.versions ?? [], version);
  change(id, ({ versions }) => ({ versions: [...versions, ...kept, version] }));
}

export async function keepVersion(desk: StudioDesk, id: string, position: number) {
  if (!desk.read().threads[id]) return;
  try {
    const version = await createStudioVersion(id, position);
    if (!version) return;
    await addVersion(desk, id, version);
    await refreshSavedEditorState();
  } catch (cause) { desk.report(id, { kind: "version", message: answerProblem(cause).message || VERSION_FAILED }); }
}

export async function respondTo(desk: StudioDesk, answer: string, id: string, message: StudioQueuedMessage, context: StudioContext, restarted: boolean, target: StudioAiTarget, place: StudioTurnPlace, control: StudioRunControl): Promise<void> {
  const thread = desk.read().threads[id];
  if (!thread?.project) return;
  const asked: Transcript = { messages: askedMessages(thread, message, context, restarted), pendingResults: [], local: thread.transcript.local || target.local };
  let replaced = false;
  desk.change(id, ({ queue }) => ({ transcript: asked, updatedAt: Date.now(), queue: queue.map((queued) => queued.id === message.id ? { ...queued, state: "running" } : queued) }));
  const from = thread.transcript.messages.length;
  desk.changeRun(answer, { phase: "answering", from, stepStartedAt: Date.now() });
  desk.saveSoon(id);
  const unwatch = place === "background" ? () => undefined : watchStudioProject(thread.project, (project) => { desk.change(id, () => ({ project })); desk.saveSoon(id); }, () => { replaced = true; control.stop(); });
  const current = desk.read().threads[id]?.queue.find((queued) => queued.id === message.id) ?? message;
  const outcome = await ask(desk, answer, id, asked, current, place, target).finally(unwatch);
  const run = runWith(desk.read(), answer);
  if (!run) return;
  if ("cause" in outcome && !run.live.messages.length && !run.live.text && (place === "background" || isRefusal(outcome.cause))) {
    desk.change(id, ({ queue }) => ({ transcript: thread.transcript, queue: queue.map((queued) => queued.id === message.id ? { ...queued, state: "planned" } : queued) }));
    throw place === "background" ? backgroundFailure(outcome.cause, current.files) : outcome.cause;
  }
  const behind = "turn" in outcome ? outcome.turn.background : null;
  const sent = behind ? [...asked.messages.slice(0, -1), behind.asked] : asked.messages;
  const history = "turn" in outcome ? { ...asked, ...historyAfter(sent, outcome.turn) } : withoutLooseEnds(withLiveAnswer(asked, run.live));
  const cause = "turn" in outcome ? outcome.turn.error : outcome.cause;
  const added = history.messages.slice(asked.messages.length);
  desk.changeRun(answer, { phase: "saving", engine: null, live: EMPTY_ANSWER, message: null, progress: null });
  desk.change(id, ({ queue, answers }) => ({
    transcript: history, updatedAt: Date.now(), queue: queue.filter((queued) => queued.id !== message.id),
    answers: [...answers, { end: history.messages.length, startedAt: run.startedAt, workedUntil: run.workedUntil, finishedAt: Date.now(), recipient: target.recipient?.key ?? null, from }],
  }));
  if (added.some(({ content }) => content.some((block) => block.type === "tool_use" && block.name === SAVE_STYLE_TOOL))) void useStudioStyles.getState().load();
  const answered = desk.read().threads[id];
  if ((cause !== null && cause !== CANCELLED) || behind?.problem || (answered && threadCard(answered))) control.hold();
  await desk.save(id).catch(() => undefined);
  if (replaced) desk.report(id, { kind: "project", message: PROJECT_REPLACED });
  else {
    if (behind?.version) await addVersion(desk, id, behind.version);
    if (behind?.problem) desk.report(id, { kind: "project", message: behind.problem });
    if (place === "app" && !thread.parent) await keepVersion(desk, id, history.messages.length);
    if (cause !== null && cause !== CANCELLED) desk.report(id, answerProblem(cause));
  }
}
