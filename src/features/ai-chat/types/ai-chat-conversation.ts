import type { useAiChat } from "../hooks/use-ai-chat";

export interface AiChatConversationProps {
  chat: ReturnType<typeof useAiChat>;
}
