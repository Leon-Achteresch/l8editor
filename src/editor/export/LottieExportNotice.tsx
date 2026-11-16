import { Info } from "lucide-react";
import { m } from "motion/react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { LottieExportNoticeProps } from "./types/lottie-export-notice";
import "./lottie-export-notice.css";

export function LottieExportNotice({ result }: LottieExportNoticeProps) {
  const { reveal } = useMotionFeedback();
  if (!result.warnings.length) return null;
  return <m.aside {...reveal} className="lottie-export-notice" aria-label="Lottie-Exporthinweise">
    <Info size={16} aria-hidden="true" />
    <div className="lottie-export-notice-body">
      <p role="status">Lottie exportiert · {result.warnings.length} {result.warnings.length === 1 ? "Hinweis" : "Hinweise"}</p>
      <MotionDisclosure title="Details" lazy>
        <div className="lottie-export-notice-details" role="group" aria-label="Lottie-Exportbericht" tabIndex={0}>
          <p>{result.path}</p>
          <ul>{result.warnings.map((warning, index) => <li key={`${index}:${warning}`}>{warning}</li>)}</ul>
        </div>
      </MotionDisclosure>
    </div>
  </m.aside>;
}
