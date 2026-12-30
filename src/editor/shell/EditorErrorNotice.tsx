import { AlertCircle, X } from "lucide-react";
import { m } from "motion/react";
import { useEffect } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { recordError } from "@/features/errors/lib/error-log";
import { ReportProblemButton } from "@/features/feedback/ReportProblemButton";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { editorErrorMessage } from "../lib/editor-error-message";
import type { EditorErrorNoticeProps } from "./types/editor-error-notice";
import "./editor-error-notice.css";

export function EditorErrorNotice({ error, onReport, onDismiss }: EditorErrorNoticeProps) {
  const { reveal } = useMotionFeedback();
  const { summary, details } = editorErrorMessage(error);
  useEffect(() => { recordError(error); }, [error]);
  return <m.div {...reveal} role="alert" className="editor-error editor-error-notice">
    <AlertCircle size={16} aria-hidden="true" />
    <div className="editor-error-body">
      <p>{summary}</p>
      {details && <MotionDisclosure title="Details" lazy><pre>{details}</pre></MotionDisclosure>}
    </div>
    <ReportProblemButton error={error} onReport={onReport} />
    {onDismiss && <IconButton icon={<X size={14} />} title="Meldung schließen" tooltip="Meldung schließen" onClick={onDismiss} />}
  </m.div>;
}
