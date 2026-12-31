import { useEffect, useEffectEvent } from "react";
import { m } from "motion/react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { StudioChats } from "./chat/StudioChats";
import { useStudioStore } from "./lib/studio-store";
import { StudioPreviewPanel } from "./preview/StudioPreviewPanel";
import type { StudioWorkspaceProps } from "./preview/types/studio-preview";
import { useAppShortcut } from "./shell/hooks/use-app-shortcut";
import { useChatChoice } from "./shell/hooks/use-chat-choice";
import { useNarrowSwitch } from "./shell/hooks/use-narrow-switch";
import { usePreviewPress } from "./shell/hooks/use-preview-press";
import { useStudioEntry } from "./shell/hooks/use-studio-entry";
import { useStudioPanes } from "./shell/hooks/use-studio-panes";
import { useThreadSteps } from "./shell/hooks/use-thread-steps";
import { useWaitingAnswer } from "./shell/hooks/use-waiting-answer";
import { informEditor } from "./shell/lib/inform-editor";
import { useStudioLayoutStore } from "./shell/lib/studio-layout-store";
import { StudioLayout } from "./shell/StudioLayout";
import { StudioSidebar } from "./shell/StudioSidebar";
import { startStageHost } from "./stage/host/lib/start-stage-host";
import "@/editor/workspace-cascade.css";

informEditor(useStudioStore);
startStageHost();

export function StudioPanels({ workspace, timelineSession }: StudioWorkspaceProps) {
  const { reveal } = useMotionFeedback();
  const { narrow, sidebar, preview, toggleSidebar, togglePreview } = useStudioPanes();
  const maximized = useStudioLayoutStore((state) => state.maximized) && preview;
  const choice = useChatChoice(workspace);
  const onKeys = useThreadSteps(choice.openThread);
  usePreviewPress();
  useNarrowSwitch();
  useWaitingAnswer();
  const { playing } = workspace;
  const showPicture = useEffectEvent(() => { if (!playing) return; useStudioLayoutStore.setState({ tab: "video" }); if (!preview) togglePreview(); });
  useEffect(() => { showPicture(); }, [playing]);
  useAppShortcut("b", () => {
    if (document.activeElement?.closest(".studio-sidebar-pane")) document.querySelector<HTMLElement>(".studio-conversation-pane")?.focus();
    toggleSidebar();
  }, useEditorVisible());
  useStudioEntry(workspace.snapshot ? workspace.snapshot.project.path : undefined);
  return <m.div {...reveal} className="editor-workspace studio-workspace">
    <StudioLayout narrow={narrow} maximized={maximized} onKeys={onKeys} sidebar={sidebar && <StudioSidebar onOpenThread={choice.openThread} onNewThread={choice.newThread} onOpenBeside={choice.openBeside} />} conversation={<StudioChats />}
      preview={preview && <StudioPreviewPanel workspace={workspace} timelineSession={timelineSession} onOpenProject={(path) => void choice.openProject(path)} />} />
  </m.div>;
}
