import type { useAiChat } from "../hooks/use-ai-chat";
import type { AnswerMode } from "./answer-mode";

export interface AiChatConversationProps {
  chat: ReturnType<typeof useAiChat>;
  mode: AnswerMode;
  onModeChange: (mode: AnswerMode) => void;
}
