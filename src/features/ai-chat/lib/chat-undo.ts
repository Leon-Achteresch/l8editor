import { pendingCard } from "./chat-cards";
import { UNDONE_NOTE } from "./chat-notes";
import type { ChatMessage, Conversation } from "../types/ai-chat";

export function noteMessage(note: string): ChatMessage {
  return { role: "user", content: [{ type: "text", text: note }] };
}

export function withUndone(conversation: Conversation, id: string): Conversation {
  const { messages, answers } = conversation;
  const undone = answers.find((answer) => answer.id === id);
  if (!undone) return conversation;
  const next = undone.end + 1;
  if (pendingCard(messages.slice(0, next))) {
    return { ...conversation, answers: answers.map((answer) => answer.id === id ? { ...answer, undone: true } : answer) };
  }
  return {
    ...conversation,
    messages: [...messages.slice(0, next), noteMessage(UNDONE_NOTE), ...messages.slice(next)],
    answers: answers.filter((answer) => answer.id !== id).map((answer) => answer.end >= next ? { ...answer, end: answer.end + 1 } : answer),
  };
}
