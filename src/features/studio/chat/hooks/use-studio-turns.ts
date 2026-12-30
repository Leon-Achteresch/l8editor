import { useMemo } from "react";
import type { StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";
import { currentVersion, finishedTurns, queuedRequest, resultsOf, turnChunks, turnModel } from "../lib/studio-turns";
import type { StudioTurnModel } from "../types/studio-turn-model";

function pendingTurn(thread: StudioThread | null, run: StudioRun | null): StudioTurnModel[] {
  const message = run?.phase === "preparing" && thread?.queue.find((queued) => queued.id === run.message);
  const request = message && queuedRequest(message);
  return request ? [{ key: "turn-pending", start: thread?.transcript.messages.length ?? 0, request, items: [], running: true, answer: null, versions: [] }] : [];
}

export function useStudioTurns(thread: StudioThread | null, run: StudioRun | null) {
  const transcript = thread?.transcript;
  const [answers, versions] = [thread?.answers, thread?.versions];
  const chunks = useMemo(() => turnChunks(transcript?.messages ?? []), [transcript?.messages]);
  const finished = useMemo(() => transcript && answers && versions ? finishedTurns({ transcript, answers, versions }, chunks) : [], [transcript, answers, versions, chunks]);
  const current = useMemo(() => transcript && versions ? currentVersion({ transcript, versions }) : null, [transcript, versions]);
  const tail = chunks.at(-1);
  if (run?.phase !== "answering" || !tail) return { turns: [...finished, ...pendingTurn(thread, run)], current };
  const messages = [...tail.messages, ...run.live.messages];
  const live = turnModel({ start: tail.start, messages }, resultsOf(messages, []), true, run.live.text);
  return { turns: [...finished.slice(0, -1), live], current };
}
