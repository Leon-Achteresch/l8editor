import { Check, CircleDashed, X } from "lucide-react";
import { memo } from "react";
import { Spinner } from "@/components/ui/spinner";
import { DECLINED, toolFailure } from "@/features/ai-chat/lib/tool-outcome";
import { BROKEN_OFF } from "../lib/studio-messages";
import { stepText } from "./lib/step-text";
import { StudioSheetImage } from "./StudioSheetImage";
import type { StudioWorkStepProps } from "./types/studio-chat-props";

export const StudioWorkStep = memo(function StudioWorkStep({ entry, running }: StudioWorkStepProps) {
  const { call, result } = entry;
  const stopped = result !== undefined && BROKEN_OFF.has(result.content);
  const failure = stopped ? null : toolFailure(call, result);
  const status = stopped ? "stopped" : result ? failure ? "error" : "done" : running ? "running" : "open";
  const { name, detail } = stepText(call, status === "running");
  return <li className="studio-step" data-status={status}>
    {status === "done" && <Check size={12} aria-label="Erledigt" />}
    {status === "error" && <X size={12} aria-label="Nicht geklappt" />}
    {(status === "open" || stopped) && <CircleDashed size={12} aria-label={stopped ? "Abgebrochen" : "Nicht ausgeführt"} />}
    {status === "running" && <Spinner aria-label="Läuft" />}
    <span className="studio-step-text" title={detail ? `${name} · ${detail}` : name}><span>{name}</span>{detail && <small>{detail}</small>}</span>
    {failure && <p>{failure === DECLINED ? "Du hast das abgelehnt." : failure}</p>}
    {result?.image && <StudioSheetImage image={result.image} label={name} />}
  </li>;
});
