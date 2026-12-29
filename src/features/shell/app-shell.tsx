import { ProjectMenuContext, ProjectMenuRegistrationContext } from "./lib/project-menu-context";
import type { ProjectMenuAction } from "./types/project-menu";
import { useMemo, useState } from "react";
import { AppHeaderSlotContext } from "./lib/app-header-slot";
import type { AppShellProps } from "./types/app-shell";
import { AppHeader } from "./app-header";
import { ChatDock } from "./chat-dock";
import { CHAT_ACTION } from "@/features/ai-chat/lib/chat-action";
import { AiConfirmHost } from "@/features/ai-chat/AiConfirmHost";
import { useLegacyKeyMigration } from "@/features/ai-chat/hooks/use-legacy-key-migration";
import { useGuideView } from "./hooks/use-guide-view";
import { useOpenChat } from "./hooks/use-open-chat";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { REPORT_ACTION } from "@/features/feedback/lib/report-action";
import { useChatPanelStore } from "@/stores/chat-panel-store";
import "./app-shell.css";

export function AppShell({ children }: AppShellProps) {
  const [projectActions, setProjectActions] = useState<ProjectMenuAction[]>([]);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  const chatOpen = useChatPanelStore((state) => state.open);
  const setChatOpen = useChatPanelStore((state) => state.setOpen);
  const closeForm = useFeedbackStore((state) => state.closeForm);
  const menuActions = useMemo(() => [...projectActions, CHAT_ACTION, REPORT_ACTION], [projectActions]);
  useLegacyKeyMigration();
  useOpenChat(() => { closeForm(); setChatOpen(true); });
  useGuideView(() => { if (chatOpen) setChatOpen(false); });
  return <ProjectMenuRegistrationContext value={setProjectActions}><ProjectMenuContext value={menuActions}><AppHeaderSlotContext value={headerSlot}><div className="app-shell"><AppHeader editorSlotRef={setHeaderSlot} chatOpen={Boolean(chatOpen)} onChatToggle={() => setChatOpen(!chatOpen)} /><div className="app-frame"><main data-slot="app-workspace-shell" className="app-workspace-shell">{children}</main>{chatOpen !== null && <ChatDock open={chatOpen} onClose={() => setChatOpen(false)} />}</div><AiConfirmHost /></div></AppHeaderSlotContext></ProjectMenuContext></ProjectMenuRegistrationContext>;
}
