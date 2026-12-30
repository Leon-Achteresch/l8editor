import type { ChatMessage, LiveAnswer, Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";
import { runOf } from "./studio-runs";

export function withLiveAnswer(asked: Transcript, live: LiveAnswer): Transcript {
  const text: ChatMessage[] = live.text.trim() ? [{ role: "assistant", content: [{ type: "text", text: live.text }] }] : [];
  return { ...asked, messages: [...asked.messages, ...live.messages, ...text] };
}

export function threadToSave(state: StudioData, id: string): StudioThread | null {
  const thread = state.threads[id];
  const run = runOf(state, id);
  if (!thread || run?.place === "child") return null;
  return run?.phase === "answering" ? { ...thread, transcript: withLiveAnswer(thread.transcript, run.live) } : thread;
}
