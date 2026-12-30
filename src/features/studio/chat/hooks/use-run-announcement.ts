import { useEffect, useRef, useState } from "react";
import { confirmSteps } from "@/features/ai-chat/lib/tool-labels";
import { threadCard } from "../../lib/studio-card";
import { endsConversation } from "../../lib/studio-messages";
import type { StudioApprovalRequest, StudioRun } from "../../types/studio-run";
import type { StudioThread } from "../../types/studio-thread";

const WORKING: Record<StudioRun["phase"], string> = { preparing: "Die Antwort wird vorbereitet.", answering: "Die KI arbeitet.", saving: "Die Version wird gespeichert.", restoring: "Die Version wird zurückgeholt." };

export function useRunAnnouncement(thread: StudioThread | null, run: StudioRun | null, approval: StudioApprovalRequest | undefined, failed: boolean) {
  const [ended, setEnded] = useState<string | null>(null);
  const running = useRef<string | null>(null);
  const answering = run?.thread ?? null;
  useEffect(() => {
    if (answering === null && running.current !== null) setEnded(running.current);
    if (answering !== null) setEnded(null);
    running.current = answering;
  }, [answering]);
  if (approval) return `Die KI wartet auf deine Freigabe: ${confirmSteps(approval.request.tool, approval.request.args).map((step) => step.label).join(", ")}.`;
  if (run) return run.stopping ? "Die Antwort wird gestoppt." : WORKING[run.phase];
  if (!thread || ended !== thread.id || failed) return "";
  const last = thread.transcript.messages.at(-1);
  if (last && endsConversation(last)) return "Die Antwort ist gestoppt.";
  return threadCard(thread) ? "Die KI hat eine Rückfrage." : "Die Antwort ist fertig.";
}
