import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { EditorWorkspaceState } from "@/editor/types/editor-workspace";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useRecordingStore } from "@/stores/recording-store";
import { findMeta, samePath } from "../../lib/studio-lists";
import { backgroundIn, runOf } from "../../lib/studio-runs";
import { useStudioStore } from "../../lib/studio-store";
import { mayLeaveWorkspace, recordingBlocks } from "../lib/leave-workspace";
import { useStudioLayoutStore } from "../lib/studio-layout-store";
import { studioTarget } from "../lib/studio-target";
import type { ChatChoice } from "../types/chat-choice";

const targetOf = (id: string) => studioTarget({ ...useStudioStore.getState(), activeThreadId: id });

async function mayShow(path: string | null) {
  return samePath(path, studioTarget(useStudioStore.getState())?.path ?? null) || mayLeaveWorkspace();
}

function somethingRuns() {
  return useStudioStore.getState().run !== null || useAiActivityStore.getState().owner !== null || useRecordingStore.getState().recording;
}

export function useChatChoice(workspace: EditorWorkspaceState): ChatChoice {
  const latest = useRef(workspace);
  useLayoutEffect(() => { latest.current = workspace; });
  const [choice] = useState(() => {
    const openProject = async (path: string) => {
      if (recordingBlocks()) return;
      const { execute, playing, togglePlayback } = latest.current;
      if (playing) togglePlayback("stop");
      const opening = { path };
      useStudioLayoutStore.setState({ opening });
      try { await execute("file.open", { path }); }
      finally { if (useStudioLayoutStore.getState().opening === opening) useStudioLayoutStore.setState({ opening: null }); }
    };
    const openChosenProject = (id: string) => {
      const target = targetOf(id);
      const project = latest.current.snapshot?.project;
      if (!target?.exists || !project || project.dirty || somethingRuns() || backgroundIn(useStudioStore.getState(), target.path)) return;
      if (!samePath(target.path, useStudioLayoutStore.getState().opening?.path ?? project.path)) void openProject(target.path);
    };
    return {
      openProject, openChosenProject,
      openThread: async (id: string) => {
        if (!await mayShow(targetOf(id)?.path ?? null)) return;
        void useStudioStore.getState().openThread(id);
        openChosenProject(id);
      },
      openBeside: (id: string) => useStudioStore.getState().openBeside(id),
      newThread: async (project: string | null) => { if (await mayShow(project)) useStudioStore.getState().newThread(project); },
    };
  });
  useEffect(() => useStudioStore.subscribe((state, previous) => {
    const { activeThreadId } = state;
    const built = activeThreadId === previous.activeThreadId && runOf(previous, activeThreadId)?.place === "background" && runOf(state, activeThreadId) === null;
    if (built && activeThreadId !== null && state.problems[activeThreadId] === undefined) choice.openChosenProject(activeThreadId);
    const variant = activeThreadId !== null && previous.activeThreadId !== null && activeThreadId !== previous.activeThreadId && !findMeta(previous.projects, activeThreadId);
    if (variant) choice.openChosenProject(activeThreadId);
    const focused = activeThreadId !== previous.activeThreadId && previous.beside !== null && previous.beside.thread === activeThreadId;
    if (focused && activeThreadId !== null) void mayLeaveWorkspace().then((allowed) => { if (allowed && useStudioStore.getState().activeThreadId === activeThreadId) choice.openChosenProject(activeThreadId); });
  }), [choice]);
  return choice;
}
