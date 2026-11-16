import { Info } from "lucide-react";
import { m } from "motion/react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { ProjectOpenNoticeProps } from "./types/project-open-notice";
import "./project-open-notice.css";

export function ProjectOpenNotice({ report }: ProjectOpenNoticeProps) {
  const { reveal } = useMotionFeedback();
  if (!report.repaired.length && !report.newerVersion) return null;
  return <m.aside {...reveal} className="project-open-notice" aria-label="Öffnungshinweise">
    <Info size={16} aria-hidden="true" />
    <div className="project-open-notice-body">
      <p role="status">{report.newerVersion ? "Mit einer neueren Engine-Version gespeichert." : "Beim Öffnen wurden Werte korrigiert."}</p>
      <MotionDisclosure title="Details" lazy>
        <div className="project-open-notice-details" role="group" aria-label="Öffnungsbericht" tabIndex={0}>
          <p>{report.path}</p>
          <p>{report.savedBy ? `Gespeichert mit L8 Engine ${report.savedBy}.` : "Speicherversion nicht angegeben."}</p>
          {report.newerVersion && <p>Beim Speichern können unbekannte Einstellungen verloren gehen.</p>}
          {report.repaired.length > 0 && <ul>{report.repaired.map((note, index) => <li key={`${index}:${note}`}>{note}</li>)}</ul>}
        </div>
      </MotionDisclosure>
    </div>
  </m.aside>;
}
