import { StudioSelect } from "@/components/interaction/StudioSelect";
import { SUBTITLE_ANIMATIONS, subtitleAnimationLabel } from "./lib/subtitle-animation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { useSubtitleImport } from "./hooks/use-subtitle-import";
import { subtitleTime } from "./lib/subtitle-import";
import type { SubtitleImportProps } from "./types/subtitle-import";
import "./subtitle-import.css";

export function SubtitleImportForm(props: SubtitleImportProps) {
  const flow = useSubtitleImport(props);
  return <div className="subtitle-import">
    <p><strong>{props.comp.name}</strong> · {props.comp.frameRate.toFixed(3)} fps · {subtitleTime(props.comp.duration)}</p>
    <label>SRT-Datei<Input aria-label="SRT-Datei" type="file" accept=".srt" disabled={flow.disabled} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ""; void flow.loadFile(file);
    }} /></label>
    <label>SRT-Text<MotionTextarea aria-label="SRT-Text" rows={6} value={flow.text} disabled={flow.disabled} onChange={event => flow.changeText(event.target.value)} placeholder={"1\n00:00:00,000 --> 00:00:02,000\nUntertitel"} /></label>
    <p className="muted">UTF-8 · bis 200 Einträge. Zeiten ab Kompositionsbeginn, auf Frames gerundet; Ende exklusiv. Keine Überlappungen oder Kürzung. Mehrzeilen und Tags bleiben wörtlicher Text.</p>
    <label>Animation<StudioSelect aria-label="Untertitelanimation" options={SUBTITLE_ANIMATIONS} value={flow.animation ?? ""} disabled={flow.disabled} onValueChange={flow.changeAnimation} /></label>
    {flow.animation && flow.animation !== "none" && <p className="muted">Einblendung in der ersten Hälfte der Cue-Frames, danach lesbar bis zum Ende. Mindestens zwei Frames je Cue.</p>}
    <Button size="sm" variant="secondary" disabled={flow.disabled || !flow.text.trim() || !flow.animation} onClick={() => { void flow.preview(); }}>Vorschau prüfen</Button>
    {flow.plan && <>
      <p>{flow.plan.cues.length} neue Textebenen · zentriert im unteren Textfeld · {subtitleAnimationLabel(flow.plan.animation)}. Vorhandene Ebenen bleiben erhalten.</p>
      <ol className="subtitle-import-preview" aria-label="Geprüfte Untertitel">
        {flow.plan.cues.map(cue => <li key={cue.number}><strong>#{cue.number} · {subtitleTime(cue.start)}–{subtitleTime(cue.end)}</strong>
          {(cue.start !== cue.sourceStart || cue.end !== cue.sourceEnd) && <small>SRT: {subtitleTime(cue.sourceStart)}–{subtitleTime(cue.sourceEnd)}</small>}
          {cue.animationEnd !== undefined && <small>Vollständig sichtbar ab {subtitleTime(cue.animationEnd)}</small>}
          <span>{cue.text}</span></li>)}
      </ol>
      <label className="subtitle-import-confirm"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value => flow.setConfirmed(value === true)} />Neue Textebenen in „{props.comp.name}“ anlegen</label>
      <Button size="sm" disabled={flow.disabled || !flow.confirmed} onClick={() => { void flow.apply(); }}>Untertitel importieren</Button>
      <Button size="sm" variant="ghost" disabled={flow.disabled} onClick={flow.discard}>Vorschau verwerfen</Button>
    </>}
    {flow.pending && <p role="status">Untertitel werden geprüft oder übernommen …</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
    {flow.message && <p role="status">{flow.message}</p>}
  </div>;
}
