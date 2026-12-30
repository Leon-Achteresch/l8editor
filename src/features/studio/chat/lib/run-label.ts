import type { StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";
import { stepText } from "./step-text";

function openCall({ live }: StudioRun) {
  const blocks = live.messages.flatMap((message) => message.content);
  const answered = new Set(blocks.flatMap((block) => block.type === "tool_result" ? [block.tool_use_id] : []));
  return blocks.find((block) => block.type === "tool_use" && !answered.has(block.id));
}

export function runLabel(run: StudioRun, thread: StudioThread): string {
  if (run.stopping) return "Wird gestoppt …";
  if (run.engine) return run.engine === "opening" ? "Projekt wird geöffnet …" : "Version wird gespeichert …";
  if (run.phase === "restoring") return "Version wird zurückgeholt …";
  if (run.phase === "saving") return "Version wird gespeichert …";
  if (run.phase === "preparing") {
    if (thread.project === null) return "Projekt wird angelegt …";
    return thread.queue.find((message) => message.id === run.message)?.files.length ? "Dateien werden importiert …" : "Projekt wird geöffnet …";
  }
  if (run.progress) return `${run.progress.text} … ${Math.round(run.progress.share * 100)} %`;
  const call = openCall(run);
  if (call?.type === "tool_use") return `${stepText(call, true).name} …`;
  return run.live.text ? "Schreibt …" : "Denkt nach …";
}
