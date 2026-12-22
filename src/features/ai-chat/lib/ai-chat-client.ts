import { Channel, invoke } from "@tauri-apps/api/core";
import { withRecentImages } from "./recent-images";
import { turnEventSchema, turnSchema } from "./chat-schemas";
import type { AgentTurn, ChatMessage, TurnEvent } from "../types/ai-chat";
import type { AiTarget } from "../types/ai-profile";

export async function sendAgentTurn(id: string, target: AiTarget, messages: ChatMessage[], onEvent: (event: TurnEvent) => void): Promise<AgentTurn> {
  const channel = new Channel<unknown>();
  channel.onmessage = (payload) => {
    const event = turnEventSchema.safeParse(payload);
    if (event.success) onEvent(event.data);
  };
  return turnSchema.parse(await invoke<unknown>("ai_agent", {
    id,
    profile: target.profile,
    model: target.model,
    messages: withRecentImages(messages),
    onEvent: channel,
  }));
}

export async function cancelAgentTurn(id: string): Promise<void> {
  await invoke("ai_cancel", { id });
}

export async function undoAnswer(id: string): Promise<void> {
  await invoke("ai_undo_answer", { id });
}
