import { ProjectMenuContext, ProjectMenuRegistrationContext } from "./lib/project-menu-context";
import type { ProjectMenuAction } from "./types/project-menu";
import { useState } from "react";
import { AppHeaderSlotContext } from "./lib/app-header-slot";
import type { AppShellProps } from "./types/app-shell";
import { AppHeader } from "./app-header";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { AiChatPanel } from "@/features/ai-chat/AiChatPanel";
import { AiConfirmHost } from "@/features/ai-chat/AiConfirmHost";
import { useLegacyKeyMigration } from "@/features/ai-chat/hooks/use-legacy-key-migration";
import { useOpenChat } from "./hooks/use-open-chat";
import "./app-shell.css";

export function AppShell({ children }: AppShellProps) {
  const [projectActions, setProjectActions] = useState<ProjectMenuAction[]>([]);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);
  const [chatOpen, setChatOpen] = useState<boolean | null>(null);
  useLegacyKeyMigration();
  useOpenChat(() => setChatOpen(true));
  return <ProjectMenuRegistrationContext value={setProjectActions}><ProjectMenuContext value={projectActions}><AppHeaderSlotContext value={headerSlot}><div className="app-shell"><AppHeader editorSlotRef={setHeaderSlot} chatOpen={Boolean(chatOpen)} onChatToggle={() => setChatOpen((open) => !open)} /><div className="app-frame"><main data-slot="app-workspace-shell" className="app-workspace-shell">{children}</main>{chatOpen !== null && <PanelBoundary name="KI-Chat" className="ai-chat" hidden={!chatOpen}><AiChatPanel open={chatOpen} onClose={() => setChatOpen(false)} /></PanelBoundary>}</div><AiConfirmHost /></div></AppHeaderSlotContext></ProjectMenuContext></ProjectMenuRegistrationContext>;
}
