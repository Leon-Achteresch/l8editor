import { AlertCircle } from "lucide-react";
import { m } from "motion/react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { editorErrorMessage } from "../lib/editor-error-message";
import type { EditorErrorNoticeProps } from "./types/editor-error-notice";
import "./editor-error-notice.css";

export function EditorErrorNotice({ error }: EditorErrorNoticeProps) {
  const { reveal } = useMotionFeedback();
  const { summary, details } = editorErrorMessage(error);
  return <m.div {...reveal} role="alert" className="editor-error editor-error-notice">
    <AlertCircle size={16} aria-hidden="true" />
    <div className="editor-error-body">
      <p>{summary}</p>
      {details && <MotionDisclosure title="Details" lazy><pre>{details}</pre></MotionDisclosure>}
    </div>
  </m.div>;
}
