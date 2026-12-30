import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioData } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { noteLabel } from "./studio-messages";
import { runOf } from "./studio-runs";

export const HELD_BACK = "Nicht gesendet: Ein Teil blieb auf deinem Gerät. Der neue Anbieter bekommt ihn nur, wenn du zustimmst.";

function isNote({ content }: ChatMessage) {
  return content.every((block) => block.type === "text" && noteLabel(block.text) !== null);
}

function lastEnd(answers: StudioThread["answers"]) {
  return Math.max(0, ...answers.map(({ end }) => end));
}

function newestLocal({ id, transcript: { messages }, answers }: StudioThread, state: Pick<StudioData, "run" | "background">) {
  const run = runOf(state, id);
  const goesOnline = run?.phase === "answering" && run.provider?.local === false;
  const parts = [...answers, { end: messages.length, from: goesOnline ? run.from : undefined, recipient: goesOnline ? run.provider?.recipient?.key : null }];
  let known = 0;
  let newest = 0;
  for (const { end, from = end, recipient } of parts) {
    if (!messages.slice(known, recipient ? from : end).every(isNote)) newest = recipient ? from : end;
    known = end;
  }
  return newest;
}

export function needsConsent(state: Pick<StudioData, "shared" | "run" | "background">, thread: StudioThread, target: StudioAiTarget): boolean {
  if (target.local || !thread.transcript.local) return false;
  const key = target.recipient?.key;
  if (!key) return true;
  const agreed = Math.max(state.shared[thread.id]?.[key] ?? 0, lastEnd(thread.answers.filter(({ recipient }) => recipient === key)));
  return newestLocal(thread, state) > agreed;
}

export function staysOnDevice({ provider }: StudioQueuedMessage, target: StudioAiTarget) {
  return provider?.local === true && !target.local;
}

export function asksBeforeSharing(state: Pick<StudioData, "target" | "shared" | "run" | "background">, thread: StudioThread | null): boolean {
  const { target } = state;
  if (!thread || !target) return false;
  return needsConsent(state, thread, target) || thread.queue.some((message) => message.state !== "planned" && message.state !== "running" && staysOnDevice(message, target));
}

export function sharingQuestion({ answers }: StudioThread, { recipient }: StudioAiTarget) {
  const talk = answers.length > 0 && answers.every((answer) => answer.recipient === null) ? "Dieses Gespräch" : "Ein Teil dieses Gesprächs";
  return `${talk} blieb bisher auf deinem Gerät. Soll jetzt alles an ${recipient?.name ?? "den neuen Anbieter"} gehen?`;
}
