import { ArrowUpRight, Check, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useTextMatchCut } from "./hooks/use-text-match-cut";
import { MatchCutPreview } from "./MatchCutPreview";
import { MATCH_CUT_FORMATS, MATCH_CUT_STYLES } from "./lib/text-match-cut-settings";
import type { AddonToolProps } from "./types/addons";

export function TextMatchCut(props: AddonToolProps) {
  const state = useTextMatchCut(props);
  const disabled = props.busy || state.pending;
  return <div className="match-cut-tool" aria-busy={state.pending}>
    <MatchCutPreview key={JSON.stringify(state.settings)} plan={state.plan} playing={state.playing} onPlayingChange={state.setPlaying} />
    <form className="match-cut-form" onSubmit={(event) => { event.preventDefault(); void state.generate(); }}>
      <fieldset disabled={disabled}>
        <label className="match-cut-field">Wort oder Phrase<Input autoFocus value={state.settings.text} maxLength={48} aria-invalid={!state.plan} onChange={(event) => state.change("text", event.target.value)} /></label>
        <p className="match-cut-field-hint">Bleibt bei jedem Schnitt im Mittelpunkt.</p>
        <div className="match-cut-field"><span>Format</span><div className="match-cut-formats" role="group" aria-label="Match-Cut-Format">
          {MATCH_CUT_FORMATS.map((format) => <Button key={format.value} size="sm" variant={state.settings.format === format.value ? "secondary" : "outline"} aria-pressed={state.settings.format === format.value} onClick={() => state.change("format", format.value)}>{format.label}</Button>)}
        </div></div>
        <label className="match-cut-field">Stil<StudioSelect aria-label="Match-Cut-Stil" value={state.settings.style} disabled={disabled} options={MATCH_CUT_STYLES} onValueChange={(value) => { const style = MATCH_CUT_STYLES.find((item) => item.value === value); if (style) state.change("style", style.value); }} /></label>
        <div className="match-cut-timing">
          <label className="match-cut-field">Dauer<StudioSelect aria-label="Match-Cut-Dauer" value={String(state.settings.duration)} disabled={disabled} options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: `${value} s` }))} onValueChange={(value) => state.change("duration", Number(value))} /></label>
          <label className="match-cut-field">Tempo<StudioSelect aria-label="Schnitte pro Sekunde" value={String(state.settings.cutsPerSecond)} disabled={disabled} options={[3, 4, 6, 8, 10, 12].map((value) => ({ value: String(value), label: `${value} Schnitte/s` }))} onValueChange={(value) => state.change("cutsPerSecond", Number(value))} /></label>
        </div>
        <label className="match-cut-field">Markierung<StudioSelect aria-label="Markierungsfarbe" value={state.settings.highlight} disabled={disabled} options={[{ value: "#f4d84a", label: "Gelb" }, { value: "#f0a075", label: "Apricot" }, { value: "#a9c9aa", label: "Salbei" }]} onValueChange={(value) => { if (value === "#f4d84a" || value === "#f0a075" || value === "#a9c9aa") state.change("highlight", value); }} /></label>
      </fieldset>
      <div className="match-cut-result">
        {state.error && <p role="alert">{state.error}</p>}
        {state.created ? <><p role="status"><Check size={14} aria-hidden="true" />Komposition erstellt.</p><Button onClick={props.onCreated}>Im Editor öffnen<ArrowUpRight size={14} aria-hidden="true" /></Button></>
          : <Button type="submit" disabled={disabled || !state.plan}><Scissors size={14} aria-hidden="true" />{state.pending ? "Wird erstellt …" : "Match Cut erstellen"}</Button>}
        <small>Neue Komposition mit editierbaren Ebenen. Export im Editor.</small>
      </div>
    </form>
    <p className="match-cut-note">Lokal generierte Beispieltexte · keine hochgeladenen Medien</p>
  </div>;
}
