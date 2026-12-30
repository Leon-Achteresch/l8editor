import { useMemo } from "react";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioProblemKind } from "../../types/studio-problem";
import type { StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";
import { latestTasks } from "../lib/studio-tasks";
import { turnChunks } from "../lib/studio-turns";

const ANSWERED = new Set<StudioProblemKind | undefined>([undefined, "save", "version"]);

export function useThreadTasks(thread: StudioThread | null, run: StudioRun | null) {
  const messages = thread?.transcript.messages;
  const live = run?.phase === "answering" && run.thread === thread?.id ? run.live.messages : null;
  const asked = useMemo(() => turnChunks(messages ?? []).at(-1)?.messages ?? [], [messages]);
  const all = useMemo(() => latestTasks(live ? [...asked, ...live] : asked), [asked, live]);
  const troubled = useStudioStore((state) => thread !== null && !ANSWERED.has(state.problems[thread.id]?.kind));
  if (live) return all;
  const last = messages?.at(-1);
  const finished = !troubled && last?.role === "assistant" && last.content.every((block) => block.type !== "tool_use");
  return !finished && all.some((task) => task.state !== "done") ? all : [];
}
