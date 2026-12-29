import { useEffect, useState } from "react";
import { findMeta } from "../../lib/studio-lists";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioData } from "../../types/studio-state";

function newsBetween(state: StudioData, previous: StudioData) {
  const added = (now: string[], before: string[]) => now === before ? undefined : now.find((id) => !before.includes(id) && id !== state.activeThreadId);
  const say = (id: string | undefined, text: string) => {
    const thread = id === undefined ? undefined : findMeta(state.projects, id);
    return thread && `„${thread.title}“ ${text}`;
  };
  const finished = previous.runningThreadId;
  const done = finished !== null && finished !== state.runningThreadId && finished !== state.activeThreadId
    && !state.waitingThreadIds.includes(finished) && !state.failedThreadIds.includes(finished);
  return say(added(state.waitingThreadIds, previous.waitingThreadIds), "wartet auf dich.")
    ?? say(added(state.failedThreadIds, previous.failedThreadIds), "ist fehlgeschlagen.")
    ?? (done ? say(finished, "ist fertig.") : undefined);
}

export function useThreadNews() {
  const [news, setNews] = useState("");
  useEffect(() => useStudioStore.subscribe((state, previous) => {
    const next = newsBetween(state, previous);
    if (next) setNews(next);
  }), []);
  return news;
}
