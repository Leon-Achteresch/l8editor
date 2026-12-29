import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import type { StudioProblemKind } from "../types/studio-problem";
import type { StudioProblemNoticeProps } from "./types/studio-chat-props";

const HINTS: Partial<Record<StudioProblemKind, string>> = {
  limit: "Wähl unten einen anderen Anbieter oder versuch es später noch einmal.",
  interrupted: "Das Gespräch ist vollständig da, das Video steht auf der letzten Version.",
};
const RETRY: Partial<Record<StudioProblemKind, string>> = { save: "Erneut speichern", version: "Erneut speichern", interrupted: "Weitermachen" };
const STARTS_OVER = new Set<StudioProblemKind>(["context", "local"]);

export function StudioProblemNotice({ problem, progressed, queued, loginLabel, onLogin }: StudioProblemNoticeProps) {
  const retry = useStudioStore((state) => state.retry);
  const startOver = useStudioStore((state) => state.continueInNewThread);
  const { kind, message } = problem;
  const label = RETRY[kind] ?? (kind === "answer" && progressed ? "Weitermachen" : "Erneut versuchen");
  const calm = kind === "interrupted";
  return <section className="studio-problem" role={calm ? "status" : "alert"} data-calm={calm || undefined}>
    <CircleAlert size={14} aria-hidden="true" />
    <p>{message}{HINTS[kind] && <> {HINTS[kind]}</>}</p>
    <div>
      {kind === "login" && <Button size="sm" onClick={onLogin}>{loginLabel}</Button>}
      {STARTS_OVER.has(kind)
        ? <Button size="sm" onClick={startOver}>Neuer Chat</Button>
        : <Button size="sm" variant={kind === "login" ? "ghost" : "secondary"} aria-disabled={queued || undefined} onClick={() => { if (!queued) retry(); }}>{queued ? "Kommt danach" : label}</Button>}
    </div>
  </section>;
}
