import { Button } from "@/components/ui/button";
import { StudioHalftone } from "../shell/StudioHalftone";
import type { StudioPreviewNoticeProps } from "./types/studio-preview";

const HORIZON_COLUMNS = 64;

export function StudioPreviewNotice({ target, busy, onOpen, onShowVideo }: StudioPreviewNoticeProps) {
  return <section className="studio-panel studio-preview-notice" aria-label="Vorschau">
    <div className="studio-preview-blank"><StudioHalftone picture="horizon" columns={HORIZON_COLUMNS} /></div>
    {target ? target.exists ? <>
      <strong>Dieser Chat gehört zu „{target.name}“</strong>
      <p>Gerade ist ein anderes Projekt offen.</p>
      <Button variant="secondary" disabled={busy} onClick={() => onOpen(target.path)}>Projekt öffnen</Button>
    </> : <>
      <strong>Projektdatei nicht gefunden</strong>
      <p>„{target.name}“ wurde verschoben oder gelöscht. Der Chat bleibt lesbar.</p>
    </> : onShowVideo ? <>
      <strong>Gerade ist kein Video offen</strong>
      <Button variant="secondary" disabled={busy} onClick={onShowVideo}>Video anzeigen</Button>
    </> : <>
      <strong>Hier erscheint dein Video</strong>
      <p>Schreib im Chat, was du brauchst, oder leg Clips dazu.</p>
    </>}
  </section>;
}
