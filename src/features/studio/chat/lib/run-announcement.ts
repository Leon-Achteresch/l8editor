import type { StudioProblem } from "../../types/studio-problem";
import type { StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";
import { threadCard } from "../../lib/studio-card";

export function runAnnouncement(thread: StudioThread | null, run: StudioRun | null, asks: boolean, problem: StudioProblem | undefined) {
  if (!thread) return "";
  if (asks) return "Die KI wartet auf deine Freigabe.";
  if (run) return run.stopping ? "Die Antwort wird gestoppt." : run.phase === "answering" ? "Die KI arbeitet." : "Die Antwort wird vorbereitet oder gesichert.";
  if (problem) return "";
  if (threadCard(thread)) return "Die KI hat eine Rückfrage.";
  return thread.answers.length ? "Die Antwort ist fertig." : "";
}
