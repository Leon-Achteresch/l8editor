import { useMemo } from "react";
import type { StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";
import { latestTasks } from "../lib/studio-tasks";
import { turnChunks } from "../lib/studio-turns";

export function useThreadTasks(thread: StudioThread | null, run: StudioRun | null) {
  const messages = thread?.transcript.messages;
  const live = run?.phase === "answering" && run.thread === thread?.id ? run.live.messages : null;
  const asked = useMemo(() => turnChunks(messages ?? []).at(-1)?.messages ?? [], [messages]);
  const all = useMemo(() => latestTasks(live ? [...asked, ...live] : asked), [asked, live]);
  return live || all.some((task) => task.state !== "done") ? all : [];
}
