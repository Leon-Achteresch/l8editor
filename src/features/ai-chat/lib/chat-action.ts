import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import { openChat } from "./open-chat-event";

export const CHAT_ACTION: ProjectMenuAction = {
  id: "app.chat",
  label: "KI-Chat öffnen",
  group: "Fenster",
  keywords: ["KI", "Assistent", "ChatGPT", "Chat", "Agent"],
  onSelect: openChat,
};
