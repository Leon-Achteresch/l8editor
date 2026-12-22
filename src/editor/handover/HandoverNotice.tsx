import { useState } from "react";
import { Handshake, X } from "lucide-react";
import { m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { HandoverNoteView } from "./HandoverNoteView";
import { useHandedNote } from "./hooks/use-handed-note";
import { handedOverBy, hasNote } from "./lib/handover-format";
import type { HandoverNoticeProps } from "./types/handover";
import "./handover.css";

export function HandoverNotice({ path }: HandoverNoticeProps) {
  const { reveal } = useMotionFeedback();
  const [hidden, setHidden] = useState(false);
  const handed = useHandedNote(path);
  if (!handed || hidden) return null;
  return <m.aside {...reveal} className="handover-notice" aria-label="Übergabe">
    <Handshake size={16} aria-hidden="true" />
    <div className="handover-notice-body">
      <p>Zuletzt übergeben {handedOverBy(handed.note.from, handed.createdAt)}</p>
      {hasNote(handed.note) && <MotionDisclosure title="Notiz"><HandoverNoteView note={handed.note} /></MotionDisclosure>}
    </div>
    <IconButton size="icon-sm" icon={<X size={14} />} title="Ausblenden" tooltip="Bis zum nächsten Öffnen ausblenden" onClick={() => setHidden(true)} />
  </m.aside>;
}
