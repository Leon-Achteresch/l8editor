import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { hasContent, useFeedbackStore } from "./lib/feedback-store";
import type { UnsentReportProps } from "./types/unsent-report";
import "./feedback.css";

export function UnsentReport({ shownIds }: UnsentReportProps) {
  const { reveal } = useMotionFeedback();
  const unsent = useFeedbackStore((state) => state.drafts.findLast((stored) => stored.state === "editing" && hasContent(stored) && !shownIds.includes(stored.id)));
  const openForm = useFeedbackStore((state) => state.openForm);
  const remove = useFeedbackStore((state) => state.remove);
  if (!unsent) return null;
  return <m.div {...reveal} className="feedback-unsent" role="status">
    <span>Du hast eine Meldung noch nicht gesendet.</span>
    <Button size="sm" variant="outline" onClick={() => openForm(unsent.id)}>Öffnen</Button>
    <Button size="sm" variant="ghost" onClick={() => remove(unsent.id)}>Verwerfen</Button>
  </m.div>;
}
