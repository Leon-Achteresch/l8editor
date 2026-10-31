import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Menu, Pause, Play, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { usePreviewSettings } from "./hooks/use-preview-settings";
import type { PreviewPanelProps } from "./types/preview-panel";

export function PreviewPanel(props: PreviewPanelProps) {
  const { comp, busy, playing, surface, execute, onPlayback } = props;
  const settings = usePreviewSettings(props);
  return <section className="preview-panel" aria-label="Vorschau">
    <div className="reference-panel-heading"><h2>Vorschau<Menu size={12} aria-hidden="true" /></h2></div>
    <div className="preview-panel-transport">
      <IconButton icon={<SkipBack size={13} />} title="Erster Frame" tooltip="Zum Anfang der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.start"); }} />
      <IconButton icon={<StepBack size={13} />} title="Vorheriger Frame" tooltip="Einen Frame zurück" disabled={!comp || busy} onClick={() => { void execute("time.previousFrame"); }} />
      <IconButton icon={playing ? <Pause size={13} /> : <Play size={13} />} title={playing ? "Vorschau anhalten" : "Vorschau wiedergeben"} tooltip="Leertaste" disabled={!comp || (busy && !playing)} onClick={onPlayback} />
      <IconButton icon={<StepForward size={13} />} title="Nächster Frame" tooltip="Einen Frame weiter" disabled={!comp || busy} onClick={() => { void execute("time.nextFrame"); }} />
      <IconButton icon={<SkipForward size={13} />} title="Letzter Frame" tooltip="Zum Ende der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.end"); }} />
    </div>
    <dl className="preview-panel-settings"><dt>Tastaturbefehl</dt><dd>Leertaste</dd>
      <dt><label><input type="checkbox" aria-label="Vorschau wiederholen" checked={settings.data?.loop ?? false} disabled={busy || !settings.data} onChange={(event) => { void settings.change({ loop: event.target.checked }); }} />Wiederholen</label></dt><dd />
      <dt>Bereich</dt><dd><StudioSelect aria-label="Vorschaubereich" value={settings.data?.range ?? "workAreaExtended"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ range: value }); }} options={[({ value: "workAreaExtended", label: <>Erweiterter Arbeitsbereich</> }), ({ value: "workArea", label: <>Arbeitsbereich</> }), ({ value: "entireDuration", label: <>Gesamte Dauer</> }), ({ value: "aroundCurrentTime", label: <>Um aktuelle Zeit</> })]} /></dd>
      <dt>Abspielen ab</dt><dd><StudioSelect aria-label="Vorschaustart" value={settings.data?.playFrom ?? "currentTime"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ playFrom: value }); }} options={[({ value: "currentTime", label: <>Aktuelle Zeit</> }), ({ value: "rangeStart", label: <>Bereichsanfang</> })]} /></dd>
      <dt>Framerate</dt><dd>{comp ? `(${Number(comp.frameRate.toFixed(2))})` : "—"}</dd>
      <dt>Auflösung</dt><dd><StudioSelect aria-label="Vorschauauflösung" value={settings.data?.resolution ?? "auto"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ resolution: value }); }} options={[({ value: "auto", label: <>Auto</> }), ({ value: "full", label: <>Voll</> }), ({ value: "half", label: <>Halb</> }), ({ value: "third", label: <>Drittel</> }), ({ value: "quarter", label: <>Viertel</> }), ({ value: "custom", label: <>Benutzerdefiniert</> })]} /></dd>
    </dl>
    {settings.isError && <p role="alert" className="preview-settings-error">{settings.error.message}</p>}
    <div className="preview-cache-progress" role="progressbar" aria-label="Vorschau vorbereiten" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(surface.progress * 100)}><span style={{ width: `${surface.progress * 100}%` }} /></div>
    <p className="preview-cache-label">{surface.preparing ? `${Math.round(surface.progress * 100)} % vorbereitet` : playing ? "Wiedergabe" : "Bereit"}</p>
  </section>;
}
