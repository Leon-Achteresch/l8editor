import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAudioKeyframes } from "./hooks/use-audio-keyframes";
import { AUDIO_TARGETS } from "./lib/audio-keyframes";
import type { AudioKeyframesDialogProps } from "./types/audio-keyframes";

export function AudioKeyframesDialog(props: AudioKeyframesDialogProps) {
  const state = useAudioKeyframes(props);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Audio zu Keyframes</DialogTitle>
          <DialogDescription>Eine Null-Ebene „Audio Amplitude“ trägt die Lautstärke je Frame des Arbeitsbereichs.</DialogDescription>
        </DialogHeader>
        <form className="studio-form" onSubmit={(event) => { event.preventDefault(); void state.run(); }}>
          {!state.hasAudio && <p role="alert" className="studio-error">Die Komposition hat keine Ebene mit Ton. Füge zuerst Audio oder ein Video mit Tonspur hinzu.</p>}
          <fieldset disabled={state.pending || !state.hasAudio} className="studio-fields">
            <label className="studio-field">
              {state.layer ? `Binden an (${state.layer.name})` : "Binden an"}
              <StudioSelect
                aria-label="Binden an"
                value={state.layer ? state.target : "none"}
                options={state.layer ? AUDIO_TARGETS : AUDIO_TARGETS.slice(0, 1)}
                disabled={!state.layer}
                onValueChange={state.chooseTarget}
              />
            </label>
            {state.bound && <label className="studio-field">
              Stärke
              <Input type="number" step="any" value={state.strength} onChange={(event) => state.setStrength(event.target.value)} />
            </label>}
          </fieldset>
          <DialogFooter>
            {state.failed && <p role="alert" className="studio-error">Keyframes konnten nicht erzeugt werden.</p>}
            <span className="studio-note">{state.layer ? "" : "Für eine Bindung genau eine Ebene wählen."}</span>
            <Button type="submit" disabled={!state.ready}>
              {state.pending ? "Wird erzeugt …" : "Erzeugen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
