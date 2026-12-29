import { useShallow } from "zustand/react/shallow";
import { samePath } from "../lib/studio-lists";
import { useStudioStore } from "../lib/studio-store";
import { studioTarget } from "../shell/lib/studio-target";
import { useOpenTarget } from "./hooks/use-open-target";
import { StudioPreviewNotice } from "./StudioPreviewNotice";
import { StudioPreviewWorkspace } from "./StudioPreviewWorkspace";
import type { StudioPreviewProps } from "./types/studio-preview";
import "./studio-preview.css";

export function StudioPreview({ workspace, timelineSession }: StudioPreviewProps) {
  const target = useStudioStore(useShallow(studioTarget));
  const entering = useStudioStore((state) => state.projectsStatus === "loading" && state.activeThreadId === null && state.newThreadProject === null);
  const running = useStudioStore((state) => state.runningThreadId !== null);
  const { snapshot, comp, busy, execute } = workspace;
  const open = snapshot?.project.path ?? null;
  const elsewhere = snapshot !== null && !entering && !samePath(target?.path ?? null, open);
  const openProject = (path: string) => void execute("file.open", { path });
  useOpenTarget(elsewhere && target?.exists ? target.path : null, !busy && !running && snapshot?.project.dirty === false, openProject);
  if (elsewhere || (!comp && !snapshot?.viewerPin)) return <StudioPreviewNotice target={elsewhere ? target : null} busy={busy || running} onOpen={openProject} />;
  return <StudioPreviewWorkspace key={snapshot?.project.epoch} workspace={workspace} timelineSession={timelineSession} />;
}
