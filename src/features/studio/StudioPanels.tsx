import { useEffect, useEffectEvent } from "react";
import { m } from "motion/react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { StudioConversation } from "./chat/StudioConversation";
import { useStudioStore } from "./lib/studio-store";
import { StudioPreview } from "./preview/StudioPreview";
import type { StudioWorkspaceProps } from "./preview/types/studio-preview";
import { useAppShortcut } from "./shell/hooks/use-app-shortcut";
import { useChatChoice } from "./shell/hooks/use-chat-choice";
import { useNarrowSwitch } from "./shell/hooks/use-narrow-switch";
import { usePreviewPress } from "./shell/hooks/use-preview-press";
import { useStudioEntry } from "./shell/hooks/use-studio-entry";
import { useStudioPanes } from "./shell/hooks/use-studio-panes";
import { informEditor } from "./shell/lib/inform-editor";
import { StudioLayout } from "./shell/StudioLayout";
import { StudioSidebar } from "./shell/StudioSidebar";
import { startStageHost } from "./stage/host/lib/start-stage-host";
import "@/editor/workspace-cascade.css";

informEditor(useStudioStore);
startStageHost();

export function StudioPanels({ workspace, timelineSession }: StudioWorkspaceProps) {
  const { reveal } = useMotionFeedback();
  const { narrow, sidebar, preview, toggleSidebar, togglePreview } = useStudioPanes();
  const choice = useChatChoice(workspace);
  usePreviewPress();
  useNarrowSwitch();
  const { playing } = workspace;
  const showPicture = useEffectEvent(() => { if (playing && !preview) togglePreview(); });
  useEffect(() => { showPicture(); }, [playing]);
  useAppShortcut("b", () => {
    if (document.activeElement?.closest(".studio-sidebar-pane")) document.querySelector<HTMLElement>(".studio-conversation-pane")?.focus();
    toggleSidebar();
  }, useEditorVisible());
  useStudioEntry(workspace.snapshot ? workspace.snapshot.project.path : undefined);
  return <m.div {...reveal} className="editor-workspace studio-workspace">
    <StudioLayout narrow={narrow} sidebar={sidebar && <StudioSidebar onOpenThread={choice.openThread} onNewThread={choice.newThread} />} conversation={<StudioConversation />}
      preview={preview && <StudioPreview workspace={workspace} timelineSession={timelineSession} onOpenProject={(path) => void choice.openProject(path)} />} />
  </m.div>;
}
