import { STOPPED_NOTE } from "@/features/ai-chat/lib/chat-notes";
import { pendingCard } from "@/features/ai-chat/lib/chat-cards";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioProblem } from "../types/studio-problem";
import type { StudioThread } from "../types/studio-thread";
import { ASK_USER_TOOL } from "./studio-tools";

const INTERRUPTED: StudioProblem = { kind: "interrupted", message: "Die Antwort wurde unterbrochen.", retry: true };

function isStopped(message: ChatMessage) {
  return message.content.some((block) => block.type === "text" && block.text === STOPPED_NOTE);
}

function openQuestion({ transcript }: StudioThread) {
  const last = transcript.messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block) => block.type === "tool_use" && block.name === ASK_USER_TOOL && !transcript.pendingResults.some((result) => result.tool_use_id === block.id)) ?? null;
}

export function threadCard(thread: StudioThread) {
  const question = openQuestion(thread);
  return question?.type === "tool_use" ? question : pendingCard(thread.transcript.messages, thread.transcript.pendingResults);
}

export function interruption(thread: StudioThread): StudioProblem | null {
  const last = thread.transcript.messages.at(-1);
  if (!last || isStopped(last)) return null;
  if (last.role === "user") return INTERRUPTED;
  const unfinished = last.content.some((block) => block.type === "tool_use") && !threadCard(thread) && !thread.transcript.pendingResults.length;
  const unrecorded = thread.answers.length > 0 && thread.answers[thread.answers.length - 1].end < thread.transcript.messages.length - 1;
  return unfinished || unrecorded ? INTERRUPTED : null;
}

export function recoveredThread(thread: StudioThread): StudioThread {
  if (!thread.queue.some((message) => message.state === "running")) return thread;
  return { ...thread, queue: thread.queue.map((message) => message.state === "running" ? { ...message, state: "stopped" } : message) };
}
