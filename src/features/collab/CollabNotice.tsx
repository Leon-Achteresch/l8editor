import { useEffect } from "react";
import { Users, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { closeSession } from "./lib/collab-api";
import { useCollabStore } from "./lib/collab-store";
import { endMessage, mediaMessage } from "./lib/end-message";
import { restoreSessionStart } from "./lib/restore-session-start";
import type { CollabNoticeProps } from "./types/view";

export function CollabNotice({ execute }: CollabNoticeProps) {
  const status = useCollabStore((state) => state.status);
  const { reveal } = useMotionFeedback();
  const ended = status.phase === "ended";
  const backup = ended ? status.backup : null;
  const media = status.role === "guest" && status.phase === "active" ? mediaMessage(status) : null;
  const message = ended ? endMessage(status) : status.phase === "reconnecting" ? "Verbindung unterbrochen. Wird wiederhergestellt …" : null;
  const shown = message ?? media;
  const close = () => { void closeSession().catch((cause: unknown) => console.error("Gemeinsame Sitzung:", cause)); };
  useEffect(() => { if (ended && !message) close(); }, [ended, message]);
  return <AnimatePresence initial={false}>
    {shown && <m.aside {...reveal} key={message ?? "media"} className="collab-notice" aria-label="Gemeinsame Sitzung">
      <Users size={16} aria-hidden="true" />
      <p role={message ? "status" : undefined}>{shown}</p>
      {ended && status.role === "guest" && <Button size="sm" variant="outline" onClick={() => { void execute("file.saveAs").then((saved) => { if (saved) close(); }); }}>Kopie speichern …</Button>}
      {backup && <Button size="sm" variant="outline" onClick={() => void restoreSessionStart(execute, backup)}>Stand vor der Sitzung wiederherstellen</Button>}
      {ended && <IconButton size="icon-sm" icon={<X size={14} />} title="Hinweis schließen" tooltip="Hinweis ausblenden" onClick={close} />}
    </m.aside>}
  </AnimatePresence>;
}
