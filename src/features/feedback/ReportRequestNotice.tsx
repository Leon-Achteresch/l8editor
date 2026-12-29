import { X } from "lucide-react";
import { m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useFeedbackStore } from "./lib/feedback-store";
import type { ReportRequestNoticeProps } from "./types/report-request";
import "./feedback.css";

export function ReportRequestNotice({ request }: ReportRequestNoticeProps) {
  const { reveal } = useMotionFeedback();
  const openForm = useFeedbackStore((state) => state.openForm);
  const endRequest = useFeedbackStore((state) => state.endRequest);
  const firstLine = request.error?.trim().split("\n")[0];
  return <m.div {...reveal} className="feedback-request" role="status">
    <div>
      <strong>Problem melden</strong>
      {firstLine && <span title={firstLine}>{firstLine}</span>}
      <small>{firstLine ? "Schreib kurz, was du gerade gemacht hast. Fehlermeldung, App-Version, System und Projektgröße gehen an die KI mit." : "Schreib kurz, was nicht klappt oder was dir fehlt. App-Version, System, Projektgröße und letzte Fehler gehen an die KI mit."}</small>
    </div>
    <Button size="sm" variant="outline" onClick={() => openForm()}>Ohne KI</Button>
    <IconButton icon={<X size={14} />} title="Doch nicht melden" tooltip="Weiter im Chat" tooltipSide="top" onClick={endRequest} />
  </m.div>;
}
