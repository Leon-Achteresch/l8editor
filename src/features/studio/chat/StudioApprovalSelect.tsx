import { Hand, Zap } from "lucide-react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useStudioStore } from "../lib/studio-store";
import { StudioApprovalMode } from "./StudioApprovalMode";
import { StudioHint } from "./StudioHint";

const HINTS = {
  ask: "Die KI fragt dich, bevor sie Dateien schreibt, zum Beispiel beim Exportieren.",
  auto: "Die KI arbeitet ohne zu fragen, solange sie im Projektordner bleibt.",
};
const OPTIONS = [
  { value: "ask", label: <StudioApprovalMode icon={Hand} name="Nachfragen" hint={HINTS.ask} /> },
  { value: "auto", label: <StudioApprovalMode icon={Zap} name="Selbstständig" hint={HINTS.auto} /> },
];

export function StudioApprovalSelect() {
  const approval = useStudioStore((state) => state.settings.approval);
  const change = useStudioStore((state) => state.changeSettings);
  return <StudioHint text={HINTS[approval]}><span>
    <StudioSelect aria-label="Freigabe" options={OPTIONS} value={approval} onValueChange={(value) => change({ approval: value === "auto" ? "auto" : "ask" })} />
  </span></StudioHint>;
}
