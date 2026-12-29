import { DialogFooter } from "@/components/ui/dialog";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useLoopSetup } from "./hooks/use-loop-setup";
import { loopValue } from "./lib/loop-setup";
import { formatLoopTime } from "./lib/loop-time";
import type { LoopSetupFormProps } from "./types/loop-setup";

export function LoopSetupForm(props:LoopSetupFormProps) {
  const flow=useLoopSetup(props);const source=props.source;
  return <div className="studio-form">
    <p><strong>{source.compName} / {source.layerName} / {source.propertyName}</strong><br />{source.selection.length} gewählte Keyframes · {formatLoopTime(source.rangeStart)}–{formatLoopTime(source.rangeEnd)} s Kompositionszeit</p>
    <div className="studio-fields">
      <label className="studio-field">Periode (s)<Input type="number" step="any" min="0.001" max="86400" aria-label="Loopperiode in Sekunden" value={flow.period} disabled={flow.disabled} onChange={e=>flow.changePeriod(e.target.value)} /></label>
      <label className="studio-field">Zeitversatz (s)<Input type="number" step="any" min="-86400" max="86400" aria-label="Loopversatz in Sekunden" value={flow.offset} disabled={flow.disabled} onChange={e=>flow.changeOffset(e.target.value)} /></label>
    </div>
    <p className="studio-note">Cycle über die gesamte Zeitachse. Positiver Versatz verschiebt den Start nach hinten. Keyframes und Interpolation bleiben erhalten; keine Nahtkorrektur.</p>
    {flow.plan && <section className="studio-form" aria-label="Loopvorschau">
      <p>Periode {flow.plan.settings.periodSeconds} s · Versatz {flow.plan.settings.offsetSeconds} s</p>
      <div className="studio-scroll" role="region" aria-label="Zeitzuordnung des Loops" tabIndex={0}><table className="studio-table"><thead><tr><th title="Kompositionssekunden, bis 9 Nachkommastellen">Zeit (s)</th><th>Quellzeit (s)</th><th>Wert</th></tr></thead><tbody>{flow.plan.samples.map(sample=><tr key={sample.compSeconds}><td>{formatLoopTime(sample.compSeconds)}</td><td>{formatLoopTime(sample.sourceCompSeconds)}</td><td>{loopValue(sample.valueJson)}</td></tr>)}</tbody></table></div>
      <p className="studio-note">Werte der Expressionruntime an sechs Prüfpunkten. Keine gerenderte Animationsvorschau. Am Periodenende springt Cycle auf den ersten Wert.</p>
      <MotionDisclosure title="Expression und Keyframe-Bereich"><pre className="studio-code">{flow.plan.expression}</pre><ul>{source.keys.filter(key=>key.selected).map(key=><li key={key.layerTick}>{formatLoopTime(key.compSeconds)} s · {loopValue(key.valueJson)}</li>)}</ul></MotionDisclosure>
      {!flow.plan.changed ? <p role="status" className="studio-note">Keine Änderung.</p> : source.expressionBefore && <p className="studio-note">Die vorhandene eigene Loop-Expression wird ersetzt.</p>}
    </section>}
    <MotionDisclosure title="Grenzen"><p className="studio-note">Ein zusammenhängender Bereich von 2–128 Keyframes auf Position, Skalierung, Drehung oder Deckkraft. Keine stummen Keyframes, fremden/deaktivierten Expressions, getrennten Positionsachsen, gesperrten Ebenen oder Time Remap. Positiver Stretch; Keyframe-Zeiten müssen exakt in Kompositionssekunden zurücklesbar sein. Bereich/Periode 0,001–86400 s, Versatz ±86400 s. Die Runtime behält verdeckte 2D-Komponenten an der ursprünglichen Zeit. Nach Retiming oder Dimensionswechsel neu prüfen.</p></MotionDisclosure>
    {flow.pending && <p role="status" className="studio-note">Loop wird geprüft oder übernommen …</p>}
    {flow.error && <p role="alert" className="studio-error">{flow.error}</p>}
    <DialogFooter>
      {flow.plan?.changed && <label className="studio-confirm mr-auto"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value=>flow.setConfirmed(value===true)} />Gezeigte Loop-Expression übernehmen</label>}
      <Button variant="outline" disabled={flow.disabled || !flow.valid} onClick={()=>void flow.preview()}>Loop prüfen</Button>
      {flow.plan?.changed && <Button disabled={flow.disabled || !flow.confirmed} onClick={()=>void flow.apply()}>Loop anwenden</Button>}
    </DialogFooter>
  </div>;
}
