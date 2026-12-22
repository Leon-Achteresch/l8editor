import { timelinePercent } from "./lib/timeline-scale";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Input } from "@/components/ui/input";
import { Film } from "lucide-react";
import { useState } from "react";
import { useSceneDetection } from "./hooks/use-scene-detection";
import type { SceneDetectionLauncherProps } from "./types/scene-detection";
import "./scene-detection.css";

export function SceneDetectionLauncher(props: SceneDetectionLauncherProps) {
  const [open, setOpen] = useState(false);
  const state = useSceneDetection({ ...props, onClose: () => setOpen(false) });
  const disabled = props.busy || state.pending;

  return <>
    <Button size="sm" variant="outline" disabled={props.busy} onClick={() => { state.reset(); setOpen(true); }}>
      <Film size={14} aria-hidden="true" />Szenen erkennen
    </Button>
    <Dialog open={open} onOpenChange={next => { if (!next && !state.pending) setOpen(false); }}>
      <DialogContent showCloseButton={!state.pending}>
        <DialogHeader>
          <DialogTitle>Szenen erkennen</DialogTitle>
          <DialogDescription>Schnittpunkte in „{props.layer.name}“ erkennen und als Marker oder Ebenenschnitte übernehmen.</DialogDescription>
        </DialogHeader>
        <label className="studio-field">
          <span>Empfindlichkeit <strong>{Math.round(state.threshold * 100)} %</strong></span>
          <Input type="range" min="0.01" max="1" step="0.01" value={state.threshold}
            aria-label="Empfindlichkeit" disabled={disabled || state.cuts !== null}
            onChange={event => state.setThreshold(Number(event.target.value))} />
        </label>
        {state.detecting && <p className="studio-note" role="status">Szenen werden analysiert …</p>}
        {state.cuts !== null && <section className="studio-form" aria-label="Erkannte Schnittpunkte">
          <div className="scene-detection-track" aria-hidden="true">
            <span className="scene-detection-layer" style={{ left: `${timelinePercent(props.layer.in, props.comp.duration)}%`, width: `${timelinePercent(props.layer.out - props.layer.in, props.comp.duration)}%` }} />
            {state.cuts.map((time, index) => <span className="scene-detection-cut" key={`${time}-${index}`} style={{ left: `${timelinePercent(time, props.comp.duration)}%` }} />)}
          </div>
          {state.cuts.length ? <p className="studio-note">{state.cuts.length} Schnittpunkt{state.cuts.length === 1 ? "" : "e"}: {state.cuts.map(time => `${time.toFixed(2)} s`).join(" · ")}</p> : <p className="studio-note">Keine Szenenwechsel gefunden.</p>}
        </section>}
        {state.cuts?.length ? <label className="studio-field">
          <span>Übernehmen als</span>
          <StudioSelect aria-label="Szenenergebnis übernehmen als" value={state.mode} disabled={disabled}
            onValueChange={value => { if (value === "markers" || value === "split") state.setMode(value); }}
            options={[{ value: "markers", label: "Marker setzen" }, { value: "split", label: "Ebenen teilen" }]} />
        </label> : null}
        {state.error && <p role="alert" className="studio-error">{state.error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={state.pending} onClick={() => setOpen(false)}>Abbrechen</Button>
          {state.cuts === null
            ? <Button disabled={disabled} onClick={() => void state.detect()}>{state.detecting ? "Analysiert …" : "Analysieren"}</Button>
            : <Button disabled={disabled || state.cuts.length === 0} onClick={() => void state.apply()}>{state.applying ? "Wird übernommen …" : state.mode === "markers" ? "Marker setzen" : "Ebenen teilen"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
