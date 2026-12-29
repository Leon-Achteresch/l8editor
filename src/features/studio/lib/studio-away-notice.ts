import { toast } from "@/lib/toast";
import type { StudioAwayNotice } from "../types/studio-away-notice";

const TEXTS: Record<StudioAwayNotice, (title: string) => string> = {
  done: (title) => `„${title}“ ist fertig.`,
  waiting: (title) => `„${title}“ wartet auf deine Antwort.`,
  failed: (title) => `„${title}“ wurde nicht fertig.`,
};

export function tellAway(notice: StudioAwayNotice, title: string, open: () => void) {
  const show = notice === "failed" ? toast.warning : notice === "waiting" ? toast.info : toast.success;
  show(TEXTS[notice](title), { id: `studio-${notice}`, action: { label: "Öffnen", onClick: () => { window.location.hash = "/studio"; open(); } } });
}
