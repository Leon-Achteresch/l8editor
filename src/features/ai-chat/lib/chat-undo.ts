import { CHANGED_NOTE, UNDONE_NOTE } from "./chat-notes";
import type { ChatMessage, Conversation, ToolResultBlock } from "../types/ai-chat";

export function noteMessage(note: string, results: ToolResultBlock[] = []): ChatMessage {
  return { role: "user", content: [...results, { type: "text", text: note }] };
}

export function withUndoStates(conversation: Conversation, undone: Readonly<Record<string, boolean>>): Conversation {
  const changed = conversation.answers.some((answer) => (undone[answer.id] ?? answer.undone) !== answer.undone);
  if (!changed) return conversation;
  return { ...conversation, stale: true, answers: conversation.answers.map((answer) => ({ ...answer, undone: undone[answer.id] ?? answer.undone })) };
}

export function messagesToKeep({ messages, answers }: Conversation): ChatMessage[] {
  const taken = new Set(answers.flatMap((answer) => answer.undone ? [answer.end] : []));
  return messages.flatMap((message, index) => {
    const open = message.content.some((block) => block.type === "tool_use");
    return taken.has(index) && !open ? [message, noteMessage(UNDONE_NOTE)] : [message];
  });
}

export function withChangedNote(messages: ChatMessage[]): ChatMessage[] {
  const last = messages.at(-1);
  if (last?.role !== "user" || last.content.some((block) => block.type === "text" && block.text === CHANGED_NOTE)) return messages;
  const results = last.content.filter((block) => block.type === "tool_result");
  const rest = last.content.filter((block) => block.type !== "tool_result");
  return [...messages.slice(0, -1), { role: "user", content: [...results, { type: "text", text: CHANGED_NOTE }, ...rest] }];
}
