import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { vectorTracePathData } from "./lib/vector-trace-preview";
import { useVectorize } from "./hooks/use-vectorize";
import type { VectorizeDialogProps } from "./types/vectorize";
import "./vectorize.css";

export function VectorizeDialog(props: VectorizeDialogProps) {
  const state = useVectorize({ ...props, onClose: () => props.onOpenChange(false) });
  const pending = state.applying || props.busy;

  const changeOpen = (next: boolean) => {
    if (!next && pending) return;
    props.onOpenChange(next);
  };

  const pathData = state.preview?.paths.map((path) => vectorTracePathData(path)).filter((path): path is string => path !== null) ?? [];

  return <Dialog open={props.open} onOpenChange={changeOpen}>
    <DialogContent showCloseButton={!pending}>
      <DialogHeader>
        <DialogTitle>Bild vektorisieren</DialogTitle>
        <DialogDescription>Konturen aus „{props.layer.name}“ als bearbeitbare Formebene erstellen.</DialogDescription>
      </DialogHeader>
      <label className="studio-field">
        <span><GlossaryTerm>Schwellwert</GlossaryTerm> <strong>{state.threshold} %</strong></span>
        <Input type="range" min="0" max="100" step="1" value={state.threshold} aria-label="Schwellwert" disabled={pending}
          onChange={event => state.setThreshold(Number(event.target.value))} />
      </label>
      <label className="studio-field">
        <span><GlossaryTerm>Toleranz</GlossaryTerm> <strong>{state.tolerance.toFixed(1)} px</strong></span>
        <Input type="range" min="0.1" max="10" step="0.1" value={state.tolerance} aria-label="Toleranz" disabled={pending}
          onChange={event => state.setTolerance(Number(event.target.value))} />
      </label>
      <label className="studio-confirm">
        <span>Umkehren</span>
        <Switch aria-label="Umkehren" checked={state.invert} disabled={pending} onCheckedChange={state.setInvert} />
      </label>
      <section className="vectorize-preview" aria-label="Vektorisierungsvorschau">
        {state.previewing && <p role="status">Vorschau wird berechnet …</p>}
        {state.preview && pathData.length > 0 && <>
          <svg role="img" aria-label="Konturvorschau" viewBox={`0 0 ${state.preview.width} ${state.preview.height}`}>
            {pathData.map((data, index) => <path key={`${index}-${data.slice(0, 24)}`} d={data} />)}
          </svg>
          <p>{state.preview.count} {state.preview.count === 1 ? "Pfad" : "Pfade"}</p>
        </>}
        {state.preview && !state.preview.count && !state.previewing && <p>Keine Konturen bei diesem Schwellwert.</p>}
      </section>
      {state.error && <p role="alert" className="studio-error">{state.error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={state.applying} onClick={() => changeOpen(false)}>Abbrechen</Button>
        <Button disabled={pending || state.previewing || !state.preview?.count} onClick={() => void state.apply()}>{state.applying ? "Wird erstellt …" : "Formebene erstellen"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
