import { Footprints, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiAnswerModeProps } from "./types/answer-mode";

export function AiAnswerMode({ mode, onChange }: AiAnswerModeProps) {
  return <div className="ai-answer-mode" data-studio-control="segmented" role="group" aria-label="Wie die KI antwortet">
    <Button variant="ghost" size="sm" aria-pressed={mode === "do"} title="Die KI ändert das Projekt für dich." onClick={() => onChange("do")}><WandSparkles aria-hidden="true" />Mach es für mich</Button>
    <Button variant="ghost" size="sm" aria-pressed={mode === "show"} title="Die KI führt dich Schritt für Schritt durch die App." onClick={() => onChange("show")}><Footprints aria-hidden="true" />Zeig mir wie</Button>
  </div>;
}
