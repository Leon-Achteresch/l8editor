import { useShallow } from "zustand/react/shallow";
import { useRecordingStore } from "@/stores/recording-store";
import { samePath } from "../lib/studio-lists";
import { backgroundIn, runOf } from "../lib/studio-runs";
import { useStudioStore } from "../lib/studio-store";
import { studioTarget } from "../shell/lib/studio-target";
import { studioCompositions } from "./lib/studio-compositions";
import { StudioBuildingNotice } from "./StudioBuildingNotice";
import { StudioPreviewNotice } from "./StudioPreviewNotice";
import { StudioPreviewWorkspace } from "./StudioPreviewWorkspace";
import type { StudioPreviewProps } from "./types/studio-preview";
import "./studio-preview.css";

export function StudioPreview({ workspace, timelineSession, onOpenProject }: StudioPreviewProps) {
  const target = useStudioStore(useShallow(studioTarget));
  const entering = useStudioStore((state) => state.projectsStatus === "loading" && state.activeThreadId === null && state.newThreadProject === null);
  const running = useStudioStore((state) => state.run !== null);
  const building = useStudioStore((state) => {
    const run = runOf(state, state.activeThreadId);
    return (run?.place === "background" ? run : backgroundIn(state, studioTarget(state)?.path ?? null))?.answer ?? null;
  });
  const recording = useRecordingStore((state) => state.recording);
  const { snapshot, comp, busy, execute } = workspace;
  const open = snapshot?.project.path ?? null;
  const elsewhere = snapshot !== null && !entering && !samePath(target?.path ?? null, open);
  if (building !== null && elsewhere && !recording) return <StudioBuildingNotice answer={building} busy={busy} onOpen={onOpenProject} />;
  if (!recording && (elsewhere || (!comp && !snapshot?.viewerPin))) {
    const { videos, scenes } = studioCompositions(snapshot?.project.items);
    const closed = elsewhere ? undefined : videos[0] ?? scenes[0];
    return <StudioPreviewNotice target={elsewhere ? target : null} busy={busy || running} onOpen={onOpenProject} onShowVideo={closed && (() => void execute("comp.open", { comp: closed.id }))} />;
  }
  return <StudioPreviewWorkspace key={snapshot?.project.epoch} workspace={workspace} timelineSession={timelineSession} />;
}
