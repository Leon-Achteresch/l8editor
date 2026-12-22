import type { useAiChat } from "../hooks/use-ai-chat";
import type { ToolResultBlock } from "./ai-chat";
import type { ChatEntry } from "./chat-entry";

export interface AiChatEntryViewProps {
  entry: ChatEntry;
  chat: ReturnType<typeof useAiChat>;
  results: Map<string, ToolResultBlock>;
  running: boolean;
}
