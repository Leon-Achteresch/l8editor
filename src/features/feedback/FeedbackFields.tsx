import { useId } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Input } from "@/components/ui/input";
import { FeedbackField } from "./FeedbackField";
import { AREAS } from "./lib/areas";
import { draftTitle } from "./lib/draft-title";
import type { FeedbackSectionProps } from "./types/feedback-form";

const KINDS = [{ value: "bug", label: "Problem" }, { value: "idea", label: "Wunsch" }];
const AREA_OPTIONS = AREAS.map((area) => ({ value: area, label: area }));

export function FeedbackFields({ form: { draft, edit, notice } }: FeedbackSectionProps) {
  const titleId = useId();
  const bug = draft.kind === "bug";
  return <>
    <div className="feedback-choices">
      <StudioSelect aria-label="Art" value={draft.kind} options={KINDS} onValueChange={(kind) => edit({ kind: kind === "idea" ? "idea" : "bug" })} />
      <StudioSelect aria-label="Bereich" value={draft.area} options={AREA_OPTIONS} onValueChange={(area) => edit({ area })} />
    </div>
    <FeedbackField label={bug ? "Was ist passiert?" : "Was wünschst du dir?"} rows={3} value={draft.description} invalid={notice?.field === "description"} onChange={(description) => edit({ description })} />
    <div className="feedback-field">
      <label htmlFor={titleId}>Kurztitel</label>
      <Input id={titleId} value={draft.title} placeholder={draftTitle(draft) || "Wird sonst aus dem Text gebildet"} onChange={(event) => edit({ title: event.target.value })} />
    </div>
    {bug && <>
      <FeedbackField label="Schritte, ein Schritt je Zeile" value={draft.steps} onChange={(steps) => edit({ steps })} />
      <FeedbackField label="Was hast du erwartet?" value={draft.expected} onChange={(expected) => edit({ expected })} />
      <FeedbackField label="Was kam stattdessen?" value={draft.actual} onChange={(actual) => edit({ actual })} />
    </>}
  </>;
}
