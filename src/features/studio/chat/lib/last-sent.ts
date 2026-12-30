import { activeThread } from "../../lib/studio-active";
import type { StudioData } from "../../types/studio-state";
import { queuedRequest, turnChunks, requestIn } from "./studio-turns";

export function lastSentText(state: StudioData): string | null {
  const thread = activeThread(state);
  if (!thread) return null;
  const queued = thread.queue.findLast((message) => message.kind === "message");
  if (queued) return queuedRequest(queued)?.text ?? null;
  const requests = turnChunks(thread.transcript.messages).map((chunk) => requestIn(chunk.messages[0])?.text);
  return requests.findLast(Boolean) ?? null;
}
