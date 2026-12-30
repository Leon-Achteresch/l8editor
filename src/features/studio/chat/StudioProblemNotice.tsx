import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { activeThread } from "../lib/studio-active";
import { asksBeforeSharing } from "../lib/studio-local-talk";
import { useStudioStore } from "../lib/studio-store";
import type { StudioProblemKind } from "../types/studio-problem";
import { useMissingProject } from "./hooks/use-missing-project";
import type { StudioProblemNoticeProps } from "./types/studio-chat-props";

const WITH_OTHER_WAYS = new Set<StudioProblemKind>(["login", "import", "missing"]);
const HINTS: Partial<Record<StudioProblemKind, string>> = {
  limit: "Wähl unten einen anderen Anbieter oder versuch es später noch einmal.",
  interrupted: "Das Gespräch ist vollständig da, das Video steht auf der letzten Version.",
};
const UNSENT = new Set<StudioProblemKind>(["save", "version"]);
const RETRY: Partial<Record<StudioProblemKind, string>> = { save: "Erneut speichern", version: "Erneut speichern", interrupted: "Weitermachen" };

export function StudioProblemNotice({ problem, progressed, queued, loginLabel, onLogin }: StudioProblemNoticeProps) {
  const retry = useStudioStore((state) => state.retry);
  const startOver = useStudioStore((state) => state.continueInNewThread);
  const sendWithoutFiles = useStudioStore((state) => state.sendWithoutFiles);
  const asks = useStudioStore((state) => asksBeforeSharing(state, activeThread(state)));
  const missing = useMissingProject();
  const { kind, message } = problem;
  const label = RETRY[kind] ?? (kind === "answer" && progressed ? "Weitermachen" : "Erneut versuchen");
  const calm = kind === "interrupted";
  return <section className="studio-problem" role={calm ? "status" : "alert"} data-calm={calm || undefined}>
    <CircleAlert size={14} aria-hidden="true" />
    <p>{message}{HINTS[kind] && <> {HINTS[kind]}</>}</p>
    <div>
      {kind === "login" && <Button size="sm" onClick={onLogin}>{loginLabel}</Button>}
      {kind === "import" && !queued && !asks && <Button size="sm" onClick={sendWithoutFiles}>Ohne diese Dateien senden</Button>}
      {kind === "missing" && <Button size="sm" onClick={missing.choose}>Datei wählen</Button>}
      {kind === "missing" && missing.goOn && <Button size="sm" variant="ghost" onClick={missing.goOn}>Letzte Version nehmen</Button>}
      {kind === "context" && <Button size="sm" onClick={startOver}>Neuer Chat</Button>}
      {kind !== "context" && (!asks || UNSENT.has(kind)) && <Button size="sm" variant={WITH_OTHER_WAYS.has(kind) ? "ghost" : "secondary"} aria-disabled={queued || undefined} onClick={() => { if (!queued) retry(); }}>{queued ? "Kommt danach" : label}</Button>}
    </div>
  </section>;
}
