import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useLoopSetup } from "./hooks/use-loop-setup";
import { loopValue } from "./lib/loop-setup";
import { formatLoopTime } from "./lib/loop-time";
import type { LoopSetupFormProps } from "./types/loop-setup";

export function LoopSetupForm(props:LoopSetupFormProps) {
  const flow=useLoopSetup(props);const source=props.source;
  return <div className="loop-setup-form">
    <p><strong>{source.compName} / {source.layerName} / {source.propertyName}</strong><br />{source.selection.length} gewählte Keys · {formatLoopTime(source.rangeStart)}–{formatLoopTime(source.rangeEnd)} s Kompositionszeit</p>
    <div className="loop-setup-fields">
      <label>Periode (s)<Input type="number" step="any" min="0.001" max="86400" aria-label="Loopperiode in Sekunden" value={flow.period} disabled={flow.disabled} onChange={e=>flow.changePeriod(e.target.value)} /></label>
      <label>Zeitversatz (s)<Input type="number" step="any" min="-86400" max="86400" aria-label="Loopversatz in Sekunden" value={flow.offset} disabled={flow.disabled} onChange={e=>flow.changeOffset(e.target.value)} /></label>
    </div>
    <p className="muted">Cycle über die gesamte Zeitachse. Positiver Versatz verschiebt den Start nach hinten. Keys und Interpolation bleiben erhalten; keine Nahtkorrektur.</p>
    <Button size="sm" variant="secondary" disabled={flow.disabled || !flow.valid} onClick={()=>void flow.preview()}>Loop prüfen</Button>
    {flow.plan && <section aria-label="Loopvorschau">
      <p>Periode {flow.plan.settings.periodSeconds} s · Versatz {flow.plan.settings.offsetSeconds} s</p>
      <div className="loop-setup-samples" role="region" aria-label="Zeitzuordnung des Loops" tabIndex={0}><table><thead><tr><th title="Kompositionssekunden, bis 9 Nachkommastellen">Zeit (s)</th><th>Quellzeit (s)</th><th>Wert</th></tr></thead><tbody>{flow.plan.samples.map(sample=><tr key={sample.compSeconds}><td>{formatLoopTime(sample.compSeconds)}</td><td>{formatLoopTime(sample.sourceCompSeconds)}</td><td>{loopValue(sample.valueJson)}</td></tr>)}</tbody></table></div>
      <p className="muted">Werte der Expressionruntime an sechs Prüfpunkten. Keine gerenderte Animationsvorschau. Am Periodenende springt Cycle auf den ersten Wert.</p>
      <details><summary>Expression und Keybereich</summary><pre>{flow.plan.expression}</pre><ul>{source.keys.filter(key=>key.selected).map(key=><li key={key.layerTick}>{formatLoopTime(key.compSeconds)} s · {loopValue(key.valueJson)}</li>)}</ul></details>
      {!flow.plan.changed ? <p role="status">Keine Änderung.</p> : <>
        {source.expressionBefore && <p>Die vorhandene eigene Loop-Expression wird ersetzt.</p>}
        <label className="loop-setup-confirm"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value=>flow.setConfirmed(value===true)} />Gezeigte Loop-Expression übernehmen</label>
        <Button size="sm" disabled={flow.disabled || !flow.confirmed} onClick={()=>void flow.apply()}>Loop anwenden</Button>
      </>}
    </section>}
    <details><summary>Grenzen</summary><p>Ein zusammenhängender Bereich von 2–128 Keys auf Position, Skalierung, Drehung oder Deckkraft. Keine gemuteten Keys, fremden/deaktivierten Expressions, getrennten Positionsachsen, gesperrten Ebenen oder Time Remap. Positiver Stretch; Keyzeiten müssen exakt in Kompositionssekunden zurücklesbar sein. Bereich/Periode 0,001–86400 s, Versatz ±86400 s. Die Runtime behält verdeckte 2D-Komponenten an der ursprünglichen Zeit. Nach Retiming oder Dimensionswechsel neu prüfen.</p></details>
    {flow.pending && <p role="status">Loop wird geprüft oder übernommen …</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
  </div>;
}
