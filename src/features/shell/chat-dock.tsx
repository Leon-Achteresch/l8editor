import { Suspense } from "react";
import { LazyAiChatPanel } from "@/features/ai-chat/LazyAiChatPanel";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { LazyFeedbackPanel } from "@/features/feedback/LazyFeedbackPanel";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import type { ChatDockProps } from "./types/chat-dock";

export function ChatDock({ open, onClose }: ChatDockProps) {
  const formId = useFeedbackStore((state) => state.formId);
  const chatOpen = open && formId === null;
  return <>
    <PanelBoundary name="KI-Chat" className="ai-chat" hidden={!chatOpen} report="form"><Suspense fallback={null}><LazyAiChatPanel open={chatOpen} onClose={onClose} /></Suspense></PanelBoundary>
    {open && formId !== null && <PanelBoundary name="Meldung" className="ai-chat" report="none"><Suspense fallback={null}><LazyFeedbackPanel id={formId} onClose={onClose} /></Suspense></PanelBoundary>}
  </>;
}
