import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAudioFadeForm } from "./hooks/use-audio-fade-form";
import { formatFadeSeconds, MAX_FADE_SECONDS } from "./lib/audio-fades";
import type { AudioFadeFormProps } from "./types/audio-fades";

export function AudioFadeForm(props: AudioFadeFormProps) {
  const { start, setStart, end, setEnd, busy, changed, valid, pending, failure, shortened, effective, save } = useAudioFadeForm(props);
  return <>
    <div className="studio-fields">
      <label className="studio-field">
        Fade-in (s)
        <Input type="number" min={0} max={MAX_FADE_SECONDS} step={0.001} value={start} disabled={busy} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label className="studio-field">
        Fade-out (s)
        <Input type="number" min={0} max={MAX_FADE_SECONDS} step={0.001} value={end} disabled={busy} onChange={(e) => setEnd(e.target.value)} />
      </label>
    </div>
    <div className="studio-box grid gap-1 text-(length:--l8-type-xs)">
      <p className="text-muted-foreground">Clipdauer {formatFadeSeconds(props.state.duration)} · 0 s schaltet den jeweiligen Fade aus</p>
      {valid && <p role="status" className="font-medium">
        {shortened ? "An Clipdauer angepasst" : "Wirksame Dauer"} · {formatFadeSeconds(effective[0] ?? 0)} rein / {formatFadeSeconds(effective[1] ?? 0)} raus
      </p>}
      {!valid && <p role="status">Je Fade 0 bis 60 s mit höchstens drei Nachkommastellen eingeben.</p>}
    </div>
    {props.state.locked && <p role="alert" className="studio-error">Der Audioclip ist gesperrt.</p>}
    {failure && <p role="alert" className="studio-error">{failure}</p>}
    <DialogFooter>
      {failure && <Button variant="outline" disabled={busy} onClick={props.reload}>Neu laden</Button>}
      <Button disabled={busy || !changed} onClick={() => { void save(); }}>{pending ? "Übernimmt …" : "Fades übernehmen"}</Button>
    </DialogFooter>
  </>;
}
