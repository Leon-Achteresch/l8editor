import { activeApproval } from "../../lib/studio-active";
import { findMeta } from "../../lib/studio-lists";
import { endsConversation } from "../../lib/studio-messages";
import { runOf } from "../../lib/studio-runs";
import { useStudioStore } from "../../lib/studio-store";
import { latestPicture } from "../lib/latest-picture";
import { runLabel } from "../lib/run-label";
import type { StudioAgentLook, StudioAgentTask } from "../types/studio-chat-props";
import { useElapsed } from "./use-elapsed";

export const AGENT_LABELS = { queued: "Wartet", waiting: "Wartet auf dich", running: "Arbeitet", failed: "Nicht geklappt", stopped: "Gestoppt", idle: "Nicht gestartet", done: "Fertig" };

function firstLine(text: string) {
  return text.split("\n").find((line) => line.trim())?.replace(/^[#*\s-]+/, "") ?? "";
}

export function useAgentState({ child, title, text, seconds, error, stopped: halted }: StudioAgentTask, parentRuns: boolean): StudioAgentLook {
  const meta = useStudioStore((state) => child === null ? undefined : findMeta(state.projects, child));
  const thread = useStudioStore((state) => child === null ? undefined : state.threads[child]);
  const run = useStudioStore((state) => runOf(state, child));
  const problem = useStudioStore((state) => child === null ? undefined : state.problems[child]?.message) ?? error;
  const asks = useStudioStore((state) => child !== null && activeApproval({ ...state, activeThreadId: child }) !== undefined);
  const elapsed = useElapsed(run?.startedAt ?? null);
  const messages = thread?.transcript.messages ?? [];
  const last = messages.at(-1);
  const answer = thread?.answers.at(-1);
  const said = messages.findLast((message) => message.role === "assistant")?.content.findLast((block) => block.type === "text");
  const stopped = last === undefined ? halted : endsConversation(last);
  const state = asks ? "waiting" : run ? "running" : problem ? "failed" : stopped ? "stopped" : answer || seconds !== null ? "done" : parentRuns ? "queued" : "idle";
  const spoken = state === "done" ? firstLine(said?.type === "text" ? said.text : text) : "";
  return {
    state, listed: meta !== undefined, title: meta?.title ?? title, stopping: run?.stopping === true, picture: latestPicture([...messages, ...run?.live.messages ?? []]),
    step: state === "running" && run && thread ? runLabel(run, thread) : state === "failed" ? problem ?? "" : spoken || AGENT_LABELS[state],
    time: run ? elapsed : answer ? answer.finishedAt - answer.startedAt : seconds === null ? null : seconds * 1_000,
  };
}
