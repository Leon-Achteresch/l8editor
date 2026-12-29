import { useEffect, useEffectEvent } from "react";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { StudioConversation } from "./chat/StudioConversation";
import { StudioPreview } from "./preview/StudioPreview";
import type { StudioPreviewProps } from "./preview/types/studio-preview";
import { useAppShortcut } from "./shell/hooks/use-app-shortcut";
import { useStudioEntry } from "./shell/hooks/use-studio-entry";
import { useStudioPanes } from "./shell/hooks/use-studio-panes";
import { StudioLayout } from "./shell/StudioLayout";
import { StudioSidebar } from "./shell/StudioSidebar";
import "@/editor/workspace-cascade.css";

export function StudioPanels({ workspace, timelineSession }: StudioPreviewProps) {
  const { reveal } = useMotionFeedback();
  const { narrow, sidebar, preview, toggleSidebar, togglePreview } = useStudioPanes();
  const { playing } = workspace;
  const showPicture = useEffectEvent(() => { if (playing && !preview) togglePreview(); });
  useEffect(() => { showPicture(); }, [playing]);
  useAppShortcut("b", () => {
    if (document.activeElement?.closest(".studio-sidebar-pane")) document.querySelector<HTMLElement>(".studio-conversation-pane")?.focus();
    toggleSidebar();
  });
  useStudioEntry(workspace.snapshot ? workspace.snapshot.project.path : undefined);
  return <m.div {...reveal} className="editor-workspace studio-workspace">
    <StudioLayout narrow={narrow} sidebar={sidebar && <StudioSidebar />} conversation={<StudioConversation />}
      preview={preview && <StudioPreview workspace={workspace} timelineSession={timelineSession} />} />
  </m.div>;
}
