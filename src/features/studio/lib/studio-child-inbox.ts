import { STOPPED_NOTE } from "@/features/ai-chat/lib/chat-notes";
import { noteMessage } from "@/features/ai-chat/lib/chat-undo";
import { applyTurnEvent, EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import type { StudioChildEvent, StudioChildStep } from "../types/studio-child-event";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRun } from "../types/studio-run";
import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";
import { createInbox } from "./studio-inbox";
import { withoutLooseEnds } from "./studio-messages";
import { withLiveAnswer } from "./studio-partial";
import { answerProblem } from "./studio-problems";
import { runOf, withoutRun, withRun } from "./studio-runs";
import { childEventSchema } from "./studio-schemas";
import { without, withThread } from "./studio-state";
import { delegateSchema } from "./studio-tool-schemas";

const CHILD_EVENT = "studio:child";

function childThread({ parent, call, child, title }: StudioChildEvent, task: string, main: StudioThread | undefined, now: number): StudioThread {
  return {
    id: child, title, project: main?.project ?? null, parent: { thread: parent, call }, createdAt: now, updatedAt: now, archived: false, unread: false, pinned: false, order: null,
    transcript: { messages: task ? [{ role: "user", content: [{ type: "text", text: task }] }] : [], pendingResults: [], local: main?.transcript.local ?? false }, queue: [], versions: [], answers: [],
  };
}

function taskText(state: StudioData, { parent, call, title }: StudioChildEvent) {
  const messages = [...state.threads[parent]?.transcript.messages ?? [], ...runOf(state, parent)?.live.messages ?? []];
  const asked = messages.flatMap((message) => message.content).find((block) => block.type === "tool_use" && block.id === call);
  const wanted = asked?.type === "tool_use" ? delegateSchema.safeParse(asked.input) : null;
  return wanted?.success ? wanted.data.tasks.find((task) => task.title === title)?.task ?? "" : "";
}

function childRun({ child }: StudioChildEvent, main: StudioRun | null, now: number): StudioRun {
  return { answer: child, thread: child, place: "child", message: null, provider: main?.provider ?? null, from: 0, phase: "answering", startedAt: now, stepStartedAt: now, workedUntil: null, stopping: false, engine: null, progress: null, live: EMPTY_ANSWER };
}

function stepped(run: StudioRun, event: Exclude<StudioChildStep, { type: "started" | "ended" }>, now: number): StudioRun {
  if (event.type === "progress") return { ...run, progress: event };
  const live = applyTurnEvent(run.live, event);
  if (event.type === "text") return { ...run, live };
  return { ...run, live, progress: null, stepStartedAt: now, workedUntil: event.type === "result" ? now : run.workedUntil };
}

function finishedTalk(thread: StudioThread, run: StudioRun, stopped: boolean) {
  const talk = withoutLooseEnds(withLiveAnswer(thread.transcript, run.live));
  return stopped ? { ...talk, messages: [...talk.messages, noteMessage(STOPPED_NOTE, talk.pendingResults)], pendingResults: [] } : talk;
}

function endChild({ update }: StudioDesk, run: StudioRun, stopped: boolean, error: string | null) {
  const now = Date.now();
  update((state) => {
    const thread = state.threads[run.thread];
    const approvals = state.approvals.filter((approval) => approval.thread !== run.thread);
    if (!thread) return { ...withoutRun(state, run), approvals };
    const transcript = finishedTalk(thread, run, stopped);
    const answer = { end: transcript.messages.length, startedAt: run.startedAt, workedUntil: run.workedUntil, finishedAt: now, recipient: run.provider?.recipient?.key ?? null, from: 0 };
    return {
      ...withoutRun(state, run), ...withThread(state, { ...thread, transcript, updatedAt: now, answers: [...thread.answers, answer] }), approvals,
      problems: error === null || stopped ? state.problems : { ...state.problems, [run.thread]: answerProblem(error) },
    };
  });
}

export function endChildren(desk: StudioDesk, parent: string) {
  const { background, threads } = desk.read();
  for (const run of Object.values(background)) if (run.place === "child" && threads[run.thread]?.parent?.thread === parent) endChild(desk, run, true, null);
}

export function createChildInbox(desk: StudioDesk) {
  const { update, read } = desk;
  return createInbox(CHILD_EVENT, (payload) => {
    const parsed = childEventSchema.safeParse(payload);
    if (!parsed.success) return;
    const { parent, child, event } = parsed.data;
    const known = read().background[child];
    if (event.type === "ended") { if (known) endChild(desk, known, event.state === "stopped", event.error); return; }
    const now = Date.now();
    update((state) => {
      const run = known ?? childRun(parsed.data, runOf(state, parent), now);
      const started = known ? {} : { ...withThread(state, childThread(parsed.data, taskText(state, parsed.data), state.threads[parent], now)), problems: without(state.problems, child) };
      return { ...started, ...withRun(state, event.type === "started" ? run : stepped(run, event, now)) };
    });
  });
}
