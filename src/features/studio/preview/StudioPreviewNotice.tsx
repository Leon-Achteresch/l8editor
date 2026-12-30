import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/illustration/Illustration";
import type { StudioPreviewNoticeProps } from "./types/studio-preview";

export function StudioPreviewNotice({ target, busy, onOpen, onShowVideo }: StudioPreviewNoticeProps) {
  return <section className="studio-panel studio-preview-notice" aria-label="Vorschau">
    {target ? target.exists ? <>
      <Illustration name="projects" size={112} />
      <strong>Dieser Chat gehört zu „{target.name}“</strong>
      <p>Gerade ist ein anderes Projekt offen.</p>
      <Button variant="secondary" disabled={busy} onClick={() => onOpen(target.path)}>Projekt öffnen</Button>
    </> : <>
      <Illustration name="search" size={112} />
      <strong>Projektdatei nicht gefunden</strong>
      <p>„{target.name}“ wurde verschoben oder gelöscht. Der Chat bleibt lesbar.</p>
    </> : onShowVideo ? <>
      <Illustration name="compositions" size={112} />
      <strong>Gerade ist kein Video offen</strong>
      <Button variant="secondary" disabled={busy} onClick={onShowVideo}>Video anzeigen</Button>
    </> : <>
      <Illustration name="compositions" size={112} />
      <strong>Hier erscheint dein Video</strong>
      <p>Schreib im Chat, was du brauchst, oder leg Clips dazu.</p>
    </>}
  </section>;
}
