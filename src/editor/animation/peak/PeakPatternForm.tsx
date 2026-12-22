import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { usePeakPattern } from "./hooks/use-peak-pattern";
import { peakUnits } from "./lib/peak-pattern";
import type { PeakFormProps } from "./types/peak-pattern";

const POINT_NAMES = ["Start", "Peak", "Ende"];
const seconds = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 9, useGrouping: false });

export function PeakPatternForm(props: PeakFormProps) {
  const flow = usePeakPattern(props);
  const unit = peakUnits[props.path];
  const vector = Array.isArray(props.property.value);

  return <>
    <div className="studio-fields">
      <label className="studio-field">Start (Compzeit in s)
        <Input type="number" step="any" min="0" disabled={flow.disabled} value={flow.start} onChange={(event) => flow.changeStart(event.target.value)} />
      </label>
      <label className="studio-field">Dauer (s)
        <Input type="number" step="any" disabled={flow.disabled} value={flow.duration} onChange={(event) => flow.changeDuration(event.target.value)} />
      </label>
      <label className="studio-field">Peakposition (%)
        <Input type="number" step="any" disabled={flow.disabled} value={flow.fraction} onChange={(event) => flow.changeFraction(event.target.value)} />
      </label>
      <label className="studio-field">Ausschlag ({unit})
        <Input
          type={vector ? "text" : "number"}
          step={vector ? undefined : "any"}
          disabled={flow.disabled}
          value={flow.delta}
          onChange={(event) => flow.changeDelta(event.target.value)}
          aria-describedby="peak-pattern-hint"
        />
      </label>
      <p id="peak-pattern-hint" className="studio-note">
        {vector && "Ausschlag als [X,Y] oder [X,Y,Z] eingeben. Unsichtbare Achsen behalten den Ausschlag 0. "}
        Die Zeiten werden auf Frames gerundet. Wähle einen freien Bereich innerhalb der Ebene.
      </p>
    </div>
    <div className="studio-actions">
      <Button variant="secondary" disabled={flow.disabled || !flow.valid} onClick={() => void flow.preview()}>
        Puls prüfen
      </Button>
      {flow.pending && <p role="status" className="studio-note">{flow.applying ? "Puls wird gesetzt …" : "Puls wird geprüft …"}</p>}
    </div>
    {flow.error && <p role="alert" className="studio-error">{flow.error}</p>}
    {flow.plan && <section className="studio-form" aria-label="Pulsplan">
      <p className="studio-note">{flow.plan.name}</p>
      <table className="studio-table">
        <thead><tr><th scope="col">Punkt</th><th scope="col">Compzeit (s)</th><th scope="col">Wert ({unit})</th></tr></thead>
        <tbody>{flow.plan.rows.map((row, index) => <tr key={row.layerTick}>
          <th scope="row">{POINT_NAMES[index]}</th>
          <td>{seconds.format(row.compSeconds)}</td>
          <td>{row.value.join(" · ")}</td>
        </tr>)}</tbody>
      </table>
      {flow.plan.changed ? <DialogFooter>
        <label className="studio-confirm mr-auto">
          <Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={(value) => flow.setConfirmed(value === true)} />
          Drei geprüfte Keyframes gemeinsam setzen
        </label>
        <Button disabled={flow.disabled || !flow.confirmed} onClick={() => void flow.apply()}>
          Puls anwenden
        </Button>
      </DialogFooter> : <p role="status" className="studio-note">Keine Änderung nötig.</p>}
    </section>}
  </>;
}
