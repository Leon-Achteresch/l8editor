import { CANCELLED, STOPPED_NOTE } from "./chat-notes";
import { noteMessage } from "./chat-undo";
import type { AgentTurn, ChatMessage, Transcript } from "../types/ai-chat";

export function historyAfter(asked: ChatMessage[], turn: AgentTurn): Pick<Transcript, "messages" | "pendingResults"> {
  const messages = [...asked, ...turn.messages];
  if (turn.error !== CANCELLED) return { messages, pendingResults: turn.pendingResults };
  return { messages: [...messages, noteMessage(STOPPED_NOTE, turn.pendingResults)], pendingResults: [] };
}
