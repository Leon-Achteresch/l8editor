import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Checkbox } from "@/components/ui/checkbox";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { usePreviewSettings } from "./hooks/use-preview-settings";
import type { PreviewPanelProps } from "./types/preview-panel";

export function PreviewPanel(props: PreviewPanelProps) {
  const { comp } = props;
  const settings = usePreviewSettings(props);
  const busy = props.busy || settings.changing;
  return <section className="preview-panel" aria-label="Vorschau">
    <div className="preview-panel-heading"><h2>Vorschauoptionen</h2></div>
    <dl className="preview-panel-settings"><dt>Tastaturbefehl</dt><dd>Leertaste</dd>
      <dt>Wiederholen</dt><dd><Checkbox aria-label="Vorschau wiederholen" checked={settings.data?.loop ?? false} disabled={busy || !settings.data} onCheckedChange={(value) => { void settings.change({ loop: value === true }); }} /></dd>
      <dt><GlossaryTerm id="workArea">Bereich</GlossaryTerm></dt><dd><StudioSelect aria-label="Vorschaubereich" value={settings.data?.range ?? "workAreaExtended"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ range: value }); }} options={[({ value: "workAreaExtended", label: <>Erweiterter Arbeitsbereich</> }), ({ value: "workArea", label: <>Arbeitsbereich</> }), ({ value: "entireDuration", label: <>Gesamte Dauer</> }), ({ value: "aroundCurrentTime", label: <>Um aktuelle Zeit</> })]} /></dd>
      <dt>Abspielen ab</dt><dd><StudioSelect aria-label="Vorschaustart" value={settings.data?.playFrom ?? "currentTime"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ playFrom: value }); }} options={[({ value: "currentTime", label: <>Aktuelle Zeit</> }), ({ value: "rangeStart", label: <>Bereichsanfang</> })]} /></dd>
      <dt><GlossaryTerm>Bildrate</GlossaryTerm></dt><dd>{comp ? `${Number(comp.frameRate.toFixed(2))} fps` : "—"}</dd>
      <dt><GlossaryTerm>Auflösung</GlossaryTerm></dt><dd><StudioSelect aria-label="Vorschauauflösung" value={settings.data?.resolution ?? "auto"} disabled={busy || !settings.data} onValueChange={(value) => { void settings.change({ resolution: value }); }} options={[({ value: "auto", label: <>Auto</> }), ({ value: "full", label: <>Voll</> }), ({ value: "half", label: <>Halb</> }), ({ value: "third", label: <>Drittel</> }), ({ value: "quarter", label: <>Viertel</> }), ({ value: "custom", label: <>Benutzerdefiniert</> })]} /></dd>
      {settings.data?.resolution === "custom" && <><dt>Skalierung</dt><dd><StudioSelect aria-label="Benutzerdefinierte Vorschauskalierung" value={settings.data.customResolution} disabled={busy} onValueChange={(value) => { void settings.change({ customResolution: Number(value) }); }} options={Array.from({ length: 40 }, (_, index) => ({ value: index + 1, label: `1:${index + 1}` }))} /></dd></>}
    </dl>
    {settings.isError && <p role="alert" className="preview-settings-error">{settings.error?.message ?? "Vorschauoptionen sind nicht verfügbar."}</p>}
  </section>;
}
