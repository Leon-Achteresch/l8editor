import { withRecentImages } from "@/features/ai-chat/lib/recent-images";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioThread } from "../types/studio-thread";
import { LOST_IMAGE } from "./studio-messages";

function withoutPictures(message: ChatMessage): ChatMessage {
  if (!message.content.some((block) => block.type === "image")) return message;
  return { ...message, content: message.content.map((block) => block.type === "image" ? { type: "text", text: LOST_IMAGE } : block) };
}

export function savedThread(thread: StudioThread): StudioThread {
  const { transcript, versions, queue } = thread;
  return {
    ...thread,
    transcript: { ...transcript, messages: withRecentImages(transcript.messages, 0).map(withoutPictures), pendingResults: transcript.pendingResults.map(({ image: _dropped, ...result }) => result) },
    versions: versions.map((version) => ({ ...version, image: null })),
    queue: queue.map((message) => message.state === "running" ? { ...message, images: [], reference: null } : message),
  };
}
