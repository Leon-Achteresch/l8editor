import { pendingCard } from "./chat-cards";
import { UNDONE_NOTE } from "./chat-notes";
import type { ChatMessage, Conversation, ToolResultBlock } from "../types/ai-chat";

export function noteMessage(note: string, results: ToolResultBlock[] = []): ChatMessage {
  return { role: "user", content: [...results, { type: "text", text: note }] };
}

function callsTools(message: ChatMessage | undefined) {
  return message?.role === "assistant" && message.content.some((block) => block.type === "tool_use");
}

export function withUndone(conversation: Conversation, id: string): Conversation {
  const { messages, answers, pendingResults } = conversation;
  const undone = answers.find((answer) => answer.id === id);
  if (!undone) return conversation;
  const next = undone.end + 1;
  const latest = next === messages.length;
  const answered = messages.slice(0, next);
  if (pendingCard(answered) || (!latest && callsTools(answered.at(-1)))) {
    return { ...conversation, answers: answers.map((answer) => answer.id === id ? { ...answer, undone: true } : answer) };
  }
  return {
    ...conversation,
    messages: [...answered, noteMessage(UNDONE_NOTE, latest ? pendingResults : []), ...messages.slice(next)],
    pendingResults: latest ? [] : pendingResults,
    answers: answers.filter((answer) => answer.id !== id).map((answer) => answer.end >= next ? { ...answer, end: answer.end + 1 } : answer),
  };
}
