import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { StudioConversation } from "./chat/StudioConversation";
import { StudioPreview } from "./preview/StudioPreview";
import type { StudioPreviewProps } from "./preview/types/studio-preview";
import { useAppShortcut } from "./shell/hooks/use-app-shortcut";
import { useStudioEntry } from "./shell/hooks/use-studio-entry";
import { useStudioPanes } from "./shell/hooks/use-studio-panes";
import { useThreadNews } from "./shell/hooks/use-thread-news";
import { StudioLayout } from "./shell/StudioLayout";
import { StudioSidebar } from "./shell/StudioSidebar";
import "@/editor/workspace-cascade.css";

export function StudioPanels({ workspace, timelineSession }: StudioPreviewProps) {
  const { reveal } = useMotionFeedback();
  const { narrow, sidebar, preview, toggleSidebar } = useStudioPanes();
  const news = useThreadNews();
  useAppShortcut("b", toggleSidebar);
  useStudioEntry(workspace.snapshot ? workspace.snapshot.project.path : undefined);
  return <m.div {...reveal} className="editor-workspace studio-workspace">
    <p role="status" className="sr-only">{news}</p>
    <StudioLayout narrow={narrow} sidebar={sidebar && <StudioSidebar />} conversation={<StudioConversation />}
      preview={preview && <StudioPreview workspace={workspace} timelineSession={timelineSession} />} />
  </m.div>;
}
