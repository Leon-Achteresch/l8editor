import type { ChatMessage, LiveAnswer, Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";

export function withLiveAnswer(asked: Transcript, live: LiveAnswer): Transcript {
  const text: ChatMessage[] = live.text.trim() ? [{ role: "assistant", content: [{ type: "text", text: live.text }] }] : [];
  return { ...asked, messages: [...asked.messages, ...live.messages, ...text] };
}

export function threadToSave({ threads, run }: StudioData, id: string): StudioThread | null {
  const thread = threads[id];
  if (!thread) return null;
  return run?.thread === id && run.phase === "answering" ? { ...thread, transcript: withLiveAnswer(thread.transcript, run.live) } : thread;
}
