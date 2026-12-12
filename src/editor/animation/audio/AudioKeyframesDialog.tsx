import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAudioKeyframes } from "./hooks/use-audio-keyframes";
import { AUDIO_TARGETS } from "./lib/audio-keyframes";
import type { AudioKeyframesDialogProps } from "./types/audio-keyframes";
import "../../export/export.css";

export function AudioKeyframesDialog(props: AudioKeyframesDialogProps) {
  const state = useAudioKeyframes(props);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>Audio zu Keyframes</DialogTitle>
          <DialogDescription>Eine Null-Ebene „Audio Amplitude“ trägt die Lautstärke je Frame des Arbeitsbereichs.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void state.run(); }}>
          {!state.hasAudio && <p role="alert" className="export-error">Die Komposition hat keine Ebene mit Ton. Füge zuerst Audio oder ein Video mit Tonspur hinzu.</p>}
          <fieldset disabled={state.pending || !state.hasAudio} className="export-main-fields">
            <label className="export-field">
              {state.layer ? `Binden an (${state.layer.name})` : "Binden an"}
              <StudioSelect
                aria-label="Binden an"
                value={state.layer ? state.target : "none"}
                options={state.layer ? AUDIO_TARGETS : AUDIO_TARGETS.slice(0, 1)}
                disabled={!state.layer}
                onValueChange={state.chooseTarget}
              />
            </label>
            {state.bound && <label className="export-field">
              Stärke
              <Input type="number" step="any" value={state.strength} onChange={(event) => state.setStrength(event.target.value)} />
            </label>}
          </fieldset>
          <div className="export-footer">
            {state.failed && <p role="alert" className="export-error">Keyframes konnten nicht erzeugt werden.</p>}
            <span>{state.layer ? "" : "Für eine Bindung genau eine Ebene wählen."}</span>
            <Button type="submit" disabled={!state.ready}>
              {state.pending ? "Wird erzeugt …" : "Erzeugen"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
