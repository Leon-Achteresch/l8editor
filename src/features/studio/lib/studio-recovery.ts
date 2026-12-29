import type { StudioProblem } from "../types/studio-problem";
import type { StudioThread } from "../types/studio-thread";
import { heldQueue } from "./studio-queue";
import { endsConversation, withoutLooseEnds } from "./studio-messages";

const INTERRUPTED: StudioProblem = { kind: "interrupted", message: "Die Antwort wurde unterbrochen." };

export function interruption(thread: StudioThread): StudioProblem | null {
  if (thread.queue.some((message) => message.state === "running")) return INTERRUPTED;
  const last = thread.transcript.messages.at(-1);
  return last?.role === "user" && !endsConversation(last) ? INTERRUPTED : null;
}

export function recoveredThread(thread: StudioThread): StudioThread {
  const broken = thread.queue.some((message) => message.state === "running");
  return {
    ...thread,
    queue: heldQueue(thread.queue.filter((message) => message.state !== "running")),
    transcript: broken ? withoutLooseEnds(thread.transcript) : thread.transcript,
  };
}
