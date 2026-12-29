import { History, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useBackupRequest } from "@/stores/backup-request-store";
import type { OlderBackupNoticeProps } from "./types/editor-session";
import "../project/project-open-notice.css";

export function OlderBackupNotice({ project, execute }: OlderBackupNoticeProps) {
  const opened = useBackupRequest((state) => state.opened);
  const showOpened = useBackupRequest((state) => state.showOpened);
  const { reveal } = useMotionFeedback();
  const backup = opened && !project?.path && opened.epoch === (project?.epoch ?? 0) ? opened : null;
  const when = backup && new Date(backup.savedAt).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
  return <AnimatePresence initial={false}>
    {backup && <m.aside {...reveal} className="project-open-notice" aria-label="Ältere Sicherung">
      <History size={16} aria-hidden="true" />
      <div className="project-open-notice-body"><p role="status">Du siehst die Sicherung vom {when}. Deine Projektdatei ist neuer und bleibt unverändert. „Speichern“ fragt nach einem neuen Ort.</p></div>
      <Button size="xs" variant="outline" onClick={() => void execute("file.open", { path: backup.project })}>Projektdatei öffnen</Button>
      <IconButton size="icon-sm" icon={<X size={14} />} title="Hinweis schließen" tooltip="Hinweis ausblenden" onClick={() => showOpened(null)} />
    </m.aside>}
  </AnimatePresence>;
}
