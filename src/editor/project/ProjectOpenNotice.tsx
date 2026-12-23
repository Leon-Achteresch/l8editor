import { Info } from "lucide-react";
import { m } from "motion/react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { NetworkMediaFolders } from "./relink/NetworkMediaFolders";
import { RelinkMissingMedia } from "./relink/RelinkMissingMedia";
import { useMissingMedia } from "./relink/hooks/use-missing-media";
import type { ProjectOpenNoticeProps } from "./types/project-open-notice";
import "./project-open-notice.css";

export function ProjectOpenNotice({ report, generation, execute }: ProjectOpenNoticeProps) {
  const { reveal } = useMotionFeedback();
  const { missing, refresh } = useMissingMedia(generation);
  const corrected = report.repaired.length > 0 || report.newerVersion;
  const unread = report.unreadFiles ?? [];
  if (!corrected && !unread.length && missing.length === 0) return null;
  return <m.aside {...reveal} className="project-open-notice" aria-label="Öffnungshinweise">
    <Info size={16} aria-hidden="true" />
    <div className="project-open-notice-body">
      {corrected && <p role="status">{report.newerVersion ? "Mit einer neueren Engine-Version gespeichert." : "Beim Öffnen wurden Werte korrigiert."}</p>}
      {unread.length > 0 && <p role="status">{unread.length === 1 ? "1 Effektdatei im Netzwerk wird nicht gelesen. Wähle sie im Effekt neu aus." : `${unread.length} Effektdateien im Netzwerk werden nicht gelesen. Wähle sie im Effekt neu aus.`}</p>}
      {missing.length > 0 && <p role="status">{missing.length === 1 ? "1 Mediendatei fehlt." : `${missing.length} Mediendateien fehlen.`}</p>}
      {missing.length > 0 && <NetworkMediaFolders generation={generation} execute={execute} />}
      {missing.length > 0 && <RelinkMissingMedia missing={missing} execute={execute} onRelinked={refresh} />}
      {(corrected || unread.length > 0) && <MotionDisclosure title="Details" lazy>
        <div className="project-open-notice-details" role="group" aria-label="Öffnungsbericht" tabIndex={0}>
          <p>{report.path}</p>
          <p>{report.savedBy ? `Gespeichert mit L8 Engine ${report.savedBy}.` : "Speicherversion nicht angegeben."}</p>
          {report.newerVersion && <p>Beim Speichern können unbekannte Einstellungen verloren gehen.</p>}
          {report.repaired.length > 0 && <ul>{report.repaired.map((note, index) => <li key={`${index}:${note}`}>{note}</li>)}</ul>}
          {unread.length > 0 && <ul aria-label="Nicht gelesene Effektdateien">{unread.map((file) => <li key={file}>{file}</li>)}</ul>}
        </div>
      </MotionDisclosure>}
    </div>
  </m.aside>;
}
