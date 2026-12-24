import { FileButton } from "@/components/interaction/FileButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useId } from "react";
import { SUBTITLE_ANIMATIONS, subtitleAnimationLabel } from "./lib/subtitle-animation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { useSubtitleImport } from "./hooks/use-subtitle-import";
import { SpeechTranscription } from "./SpeechTranscription";
import { missingSubtitleInput, subtitleTarget, subtitleTime } from "./lib/subtitle-import";
import type { SubtitleImportProps } from "./types/subtitle-import";
import "./subtitle-import.css";

export function SubtitleImportForm(props: SubtitleImportProps) {
  const flow = useSubtitleImport(props);
  const hintId = useId();
  const missing = flow.disabled ? null : missingSubtitleInput(flow.text, flow.animation);
  return <div className="subtitle-import">
    <p><strong>{props.comp.name}</strong> · {subtitleTarget(props.comp.frameRate, props.comp.duration)}</p>
    <div className="subtitle-import-file"><span aria-hidden="true">SRT-Datei</span><FileButton label="SRT-Datei" accept=".srt" disabled={flow.disabled} onFile={file => void flow.loadFile(file)} /></div>
    <SpeechTranscription comp={props.comp.id} disabled={flow.disabled} onText={flow.changeText} />
    <label>SRT-Text<MotionTextarea aria-label="SRT-Text" rows={6} value={flow.text} disabled={flow.disabled} onChange={event => flow.changeText(event.target.value)} placeholder={"1\n00:00:00,000 --> 00:00:02,000\nUntertitel"} /></label>
    <p className="muted">Die Zeiten zählen ab dem Anfang deines Videos. Untertitel dürfen sich nicht überschneiden und nicht über das Ende hinausgehen. Möglich sind bis zu 200.</p>
    <label>Animation<StudioSelect aria-label="Untertitelanimation" options={SUBTITLE_ANIMATIONS} value={flow.animation ?? ""} disabled={flow.disabled} onValueChange={flow.changeAnimation} /></label>
    {flow.animation && flow.animation !== "none" && <p className="muted">Die Animation läuft in der ersten Hälfte jedes Untertitels. Danach bleibt der Text stehen.</p>}
    <Button size="sm" variant="secondary" disabled={flow.disabled || Boolean(missing)} aria-describedby={missing ? hintId : undefined} onClick={() => { void flow.preview(); }}>Vorschau prüfen</Button>
    {missing && <p id={hintId} className="muted">{missing}</p>}
    {flow.plan && <>
      <p>{flow.plan.cues.length === 1 ? "1 neue Textebene" : `${flow.plan.cues.length} neue Textebenen`} · unten in der Mitte · {subtitleAnimationLabel(flow.plan.animation)}. Deine anderen Ebenen bleiben unverändert.</p>
      <ol className="subtitle-import-preview" aria-label="Geprüfte Untertitel">
        {flow.plan.cues.map(cue => <li key={cue.number}><strong>#{cue.number} · {subtitleTime(cue.start)}–{subtitleTime(cue.end)}</strong>
          {(cue.start !== cue.sourceStart || cue.end !== cue.sourceEnd) && <small>In der Datei: {subtitleTime(cue.sourceStart)}–{subtitleTime(cue.sourceEnd)}</small>}
          {cue.animationEnd !== undefined && <small>Vollständig sichtbar ab {subtitleTime(cue.animationEnd)}</small>}
          <span>{cue.text}</span></li>)}
      </ol>
      <label className="subtitle-import-confirm"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value => flow.setConfirmed(value === true)} />Neue Textebenen in „{props.comp.name}“ anlegen</label>
      <Button size="sm" disabled={flow.disabled || !flow.confirmed} aria-describedby={flow.confirmed ? undefined : hintId} onClick={() => { void flow.apply(); }}>Untertitel importieren</Button>
      {!flow.disabled && !flow.confirmed && <p id={hintId} className="muted">Setz zuerst das Häkchen.</p>}
      <Button size="sm" variant="ghost" disabled={flow.disabled} onClick={flow.discard}>Vorschau verwerfen</Button>
    </>}
    {flow.pending && <p role="status">Untertitel werden geprüft oder übernommen …</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
    {flow.message && <p role="status">{flow.message}</p>}
  </div>;
}
