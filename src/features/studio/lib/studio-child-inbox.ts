import { STOPPED_NOTE } from "@/features/ai-chat/lib/chat-notes";
import { noteMessage } from "@/features/ai-chat/lib/chat-undo";
import { withRecentImages } from "@/features/ai-chat/lib/recent-images";
import { EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioChildEvent } from "../types/studio-child-event";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioRun } from "../types/studio-run";
import type { StudioThread } from "../types/studio-thread";
import { createEventBuffer } from "./studio-event-buffer";
import { createInbox } from "./studio-inbox";
import { withoutLooseEnds } from "./studio-messages";
import { withLiveAnswer } from "./studio-partial";
import { answerProblem } from "./studio-problems";
import { showEvents } from "./studio-respond";
import { runOf, withoutRun, withRun } from "./studio-runs";
import { childEventSchema } from "./studio-schemas";
import { without, withThread } from "./studio-state";

const CHILD_EVENT = "studio:child";

function childThread({ parent, call, child, title }: StudioChildEvent, asked: ChatMessage, main: StudioThread | undefined, now: number): StudioThread {
  return {
    id: child, title, project: main?.project ?? null, parent: { thread: parent, call }, createdAt: now, updatedAt: now, archived: false, unread: false, pinned: false, order: null,
    transcript: { messages: [asked], pendingResults: [], local: main?.transcript.local ?? false }, queue: [], versions: [], answers: [],
  };
}

function childRun({ child }: StudioChildEvent, main: StudioRun | null, now: number): StudioRun {
  return { answer: child, thread: child, place: "child", message: null, provider: main?.provider ?? null, from: 0, phase: "answering", startedAt: now, stepStartedAt: now, workedUntil: null, stopping: false, engine: null, progress: null, live: EMPTY_ANSWER };
}

function finishedTalk(thread: StudioThread, run: StudioRun, stopped: boolean) {
  const { messages, ...talk } = withoutLooseEnds(withLiveAnswer(thread.transcript, run.live));
  const kept = withRecentImages(messages, 1);
  return stopped ? { ...talk, messages: [...kept, noteMessage(STOPPED_NOTE, talk.pendingResults)], pendingResults: [] } : { ...talk, messages: kept };
}

export function createChildInbox(desk: StudioDesk) {
  const { update, read } = desk;
  const buffers = new Map<string, ReturnType<typeof createEventBuffer>>();

  function end(child: string, stopped: boolean, error: string | null) {
    buffers.get(child)?.close();
    buffers.delete(child);
    const now = Date.now();
    update((state) => {
      const run = state.background[child];
      if (run?.place !== "child") return {};
      const thread = state.threads[child];
      const approvals = state.approvals.filter((approval) => approval.thread !== child);
      if (!thread) return { ...withoutRun(state, run), approvals };
      const transcript = finishedTalk(thread, run, stopped);
      const answer = { end: transcript.messages.length, startedAt: run.startedAt, workedUntil: run.workedUntil, finishedAt: now, recipient: run.provider?.recipient?.key ?? null, from: 0 };
      return {
        ...withoutRun(state, run), ...withThread(state, { ...thread, transcript, updatedAt: now, answers: [...thread.answers, answer] }), approvals,
        problems: error === null || stopped ? state.problems : { ...state.problems, [child]: answerProblem(error) },
      };
    });
  }

  function start(told: StudioChildEvent, asked: ChatMessage) {
    const { parent, child } = told;
    const now = Date.now();
    buffers.set(child, createEventBuffer((events) => showEvents(desk, child, events)));
    update((state) => ({
      ...withThread(state, childThread(told, asked, state.threads[parent], now)), problems: without(state.problems, child),
      ...withRun(state, childRun(told, runOf(state, parent), now)),
    }));
  }

  const open = createInbox(CHILD_EVENT, (payload) => {
    const parsed = childEventSchema.safeParse(payload);
    if (!parsed.success) return;
    const { child, event } = parsed.data;
    if (event.type === "started") start(parsed.data, event.asked);
    else if (event.type === "ended") end(child, event.state === "stopped", event.error);
    else buffers.get(child)?.push(event);
  });

  return {
    open,
    endAll: (parent: string) => {
      const { background, threads } = read();
      for (const { place, thread } of Object.values(background)) if (place === "child" && threads[thread]?.parent?.thread === parent) end(thread, true, null);
    },
  };
}
