import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { KeyframeAssistCurve } from "./KeyframeAssistCurve";
import { useKeyframeAssist } from "./hooks/use-keyframe-assist";
import type { KeyframeAssistDialogProps } from "./types/keyframe-assist";
import "../../export/export.css";
import "./keyframe-assist.css";

export function KeyframeAssistDialog(props: KeyframeAssistDialogProps) {
  const state = useKeyframeAssist(props);
  const smooth = props.mode === "smooth";
  return (
    <Dialog open={props.open} onOpenChange={(open) => { if (!state.pending) props.onOpenChange(open); }}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>{state.config.title}</DialogTitle>
          <DialogDescription>
            {smooth ? "Ersetzt die gewählten Keyframes durch möglichst wenige, die innerhalb der Toleranz bleiben." : "Fügt zwischen dem ersten und letzten gewählten Keyframe zufällige Abweichungen ein."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void (state.preview ? state.apply() : state.check()); }}>
          {!state.enough && <p role="alert" className="export-error">Wähle mindestens {state.config.minKeys} Keyframes einer Eigenschaft.</p>}
          <fieldset disabled={state.pending || !state.enough} className="export-main-fields">
            <label className="export-field">
              {smooth ? "Toleranz" : "Frequenz (pro s)"}
              <Input type="number" step="any" min="0" value={state.first} onChange={(event) => state.changeFirst(event.target.value)} />
            </label>
            {!smooth && <label className="export-field">
              Stärke
              <Input type="number" step="any" min="0" value={state.second} onChange={(event) => state.changeSecond(event.target.value)} />
            </label>}
          </fieldset>
          {state.preview?.properties.map((property) => <KeyframeAssistCurve key={`${property.layer}:${property.prop}`} property={property} />)}
          <div className="export-footer">
            {state.error && <p role="alert" className="export-error">{state.error}</p>}
            <div className="keyframe-assist-actions">
            <Button type="button" variant="outline" disabled={state.pending || !state.enough || !state.valid} onClick={() => void state.check()}>
              Vorschau
            </Button>
            <Button type="button" disabled={state.pending || !state.preview} onClick={() => void state.apply()}>
              Anwenden
            </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
