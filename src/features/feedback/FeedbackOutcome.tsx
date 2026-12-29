import { CircleCheck, Copy, ExternalLink, Pencil } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { FeedbackSectionProps } from "./types/feedback-form";

export function FeedbackOutcome({ form }: FeedbackSectionProps) {
  const status = useRef<HTMLParagraphElement>(null);
  const { finished } = form;
  useEffect(() => { if (finished) status.current?.focus(); }, [finished]);
  const sent = form.state === "sent";
  const shortened = !sent && form.isShortened();
  return <div className="feedback-outcome">
    <p ref={status} role="status" tabIndex={-1}><CircleCheck size={14} aria-hidden="true" />{sent ? "Gesendet. Danke!" : "Auf GitHub geöffnet. Sende die Meldung dort ab."}</p>
    {shortened && <p>Der Text war zu lang für die Adresse. Kopiere ihn ganz und füge ihn auf GitHub ein.</p>}
    {form.screenshot && <p>Bilder nimmt GitHub nur im Browser an: Bild kopieren und dort einfügen.</p>}
    <div className="feedback-actions">
      <Button size="sm" variant="secondary" disabled={form.task !== null} onClick={form.reopen}><ExternalLink aria-hidden="true" />{sent ? "Ansehen" : "Erneut öffnen"}</Button>
      {shortened && <Button size="sm" variant="secondary" disabled={form.task !== null} onClick={form.copyText}><Copy aria-hidden="true" />Text kopieren</Button>}
      {form.screenshot && <Button size="sm" variant="secondary" disabled={form.task !== null} onClick={form.copyScreenshot}><Copy aria-hidden="true" />Bild kopieren</Button>}
      {!sent && <Button size="sm" variant="ghost" onClick={form.editAgain}><Pencil aria-hidden="true" />Bearbeiten</Button>}
    </div>
    {form.notice && <p role={form.notice.tone === "error" ? "alert" : "status"} data-tone={form.notice.tone}>{form.notice.text}</p>}
  </div>;
}
