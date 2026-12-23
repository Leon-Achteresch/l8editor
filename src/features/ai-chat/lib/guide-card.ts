import { describeProgress } from "@/features/guide/lib/guide-hints";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { ToolUseBlock } from "../types/ai-chat";
import { leaveIssueCard } from "./issue-prompt";

export const SHOW_STEPS_TOOL = "show_steps";
const UNFINISHED = "Der Nutzer hat die Führung nicht abgeschlossen und schreibt stattdessen die folgende Nachricht.";

export function supersededBy(card: ToolUseBlock) {
  if (card.name !== SHOW_STEPS_TOOL) return leaveIssueCard(card);
  return useGuideStore.getState().outcomes[card.id] ?? UNFINISHED;
}

export function guideProgress(): string | null {
  const { run, world } = useGuideStore.getState();
  return run?.status === "running" && world ? describeProgress(run, world) : null;
}
