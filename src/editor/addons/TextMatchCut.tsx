import { ArrowUpRight, Check, Scissors } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { useTextMatchCut } from "./hooks/use-text-match-cut";
import { MatchCutPreview } from "./MatchCutPreview";
import { MatchCutOptions } from "./MatchCutOptions";
import { MAX_MATCH_CUT_CHARACTERS, limitMatchCutText, matchCutTextLength } from "./lib/text-match-cut-text";
import { MATCH_CUT_FORMATS } from "./lib/text-match-cut-settings";
import type { AddonToolProps } from "./types/addons";

export function TextMatchCut(props: AddonToolProps) {
  const state = useTextMatchCut(props);
  const formatId = useId();
  const disabled = props.busy || state.pending;
  return <div className="match-cut-tool" aria-busy={state.pending}>
    <MatchCutPreview key={JSON.stringify(state.settings)} plan={state.plan} playing={state.playing} onPlayingChange={state.setPlaying} />
    <form className="studio-form" onSubmit={(event) => { event.preventDefault(); void state.generate(); }}>
      <fieldset className="studio-fields" disabled={disabled}>
        <label className="studio-field"><span className="match-cut-text-label">Wort oder Phrase<small aria-hidden="true">{matchCutTextLength(state.settings.text)}/{MAX_MATCH_CUT_CHARACTERS}</small></span><Input autoFocus aria-label="Wort oder Phrase" aria-description="Maximal 48 Zeichen." value={state.settings.text} aria-invalid={!state.plan} onChange={(event) => state.change("text", limitMatchCutText(event.target.value))} /></label>
        <div className="studio-field"><span>Format</span><div className="match-cut-formats" data-studio-control="segmented" role="group" aria-label="Match-Cut-Format">
          {MATCH_CUT_FORMATS.map((format) => <Button key={format.value} size="sm" variant="ghost" aria-pressed={state.settings.format === format.value} onClick={() => state.change("format", format.value)}>{state.settings.format === format.value && <SelectionIndicator layoutId={formatId} />}{format.label}</Button>)}
        </div></div>
        <MotionDisclosure title="Weitere Optionen" disabled={disabled} lazy>
          <MatchCutOptions settings={state.settings} disabled={disabled} onChange={state.change} />
        </MotionDisclosure>
      </fieldset>
      <div className="match-cut-result">
        {state.error && <p role="alert" className="studio-error">{state.error}</p>}
        {state.created ? <><p role="status"><Check size={14} aria-hidden="true" />Komposition erstellt.</p><Button onClick={props.onCreated}>Im Editor öffnen<ArrowUpRight size={14} aria-hidden="true" /></Button></>
          : <Button type="submit" disabled={disabled || !state.plan}><Scissors size={14} aria-hidden="true" />{state.pending ? "Wird erstellt …" : "Match Cut erstellen"}</Button>}
        <small className="studio-note">Neue Komposition mit editierbaren Ebenen. Export im Editor.</small>
      </div>
    </form>
    <p className="studio-note">Lokal generierte Beispieltexte · keine hochgeladenen Medien</p>
  </div>;
}
