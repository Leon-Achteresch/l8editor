import { AiChatPanel } from "@/features/ai-chat/AiChatPanel";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { FeedbackPanel } from "@/features/feedback/FeedbackPanel";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import type { ChatDockProps } from "./types/chat-dock";

export function ChatDock({ open, onClose }: ChatDockProps) {
  const formId = useFeedbackStore((state) => state.formId);
  const chatOpen = open && formId === null;
  return <>
    <PanelBoundary name="KI-Chat" className="ai-chat" hidden={!chatOpen} report="form"><AiChatPanel open={chatOpen} onClose={onClose} /></PanelBoundary>
    {open && formId !== null && <PanelBoundary name="Meldung" className="ai-chat" report="none"><FeedbackPanel id={formId} onClose={onClose} /></PanelBoundary>}
  </>;
}
