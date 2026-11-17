import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useTextReplace } from "./hooks/use-text-replace";
import { TextReplaceResults } from "./TextReplaceResults";
import type { TextReplaceFormProps } from "./types/text-replace";

export function TextReplaceForm(props: TextReplaceFormProps) {
  const flow=useTextReplace(props);
  return <div className="text-replace-form">
    <fieldset disabled={flow.disabled}><legend>Kompositionen wählen</legend><div className="text-replace-comps">{props.comps.map(comp=><label className="text-replace-check" key={comp.id}><Checkbox checked={flow.comps.includes(comp.id)} disabled={flow.disabled || (!flow.comps.includes(comp.id) && flow.comps.length>=32)} onCheckedChange={()=>flow.toggleComp(comp.id)} />{comp.name}</label>)}</div></fieldset>
    <label>Wörtlich suchen<Input aria-label="Suchtext" value={flow.needle} disabled={flow.disabled} onChange={e=>flow.changeNeedle(e.target.value)} /></label>
    <p className="muted">Groß-/Kleinschreibung beachten. Keine Regex; nicht überlappende Treffer. Maximal 32 Kompositionen, 128 Textebenen und 200 Treffer.</p>
    <Button size="sm" variant="secondary" disabled={flow.disabled || !flow.canSearch} onClick={()=>void flow.find()}>Text suchen</Button>
    {flow.search && !flow.plan && <TextReplaceResults search={flow.search} selected={flow.selected} disabled={flow.disabled} onToggle={flow.toggleMatch} />}
    <label>Ersetzen durch<Input aria-label="Ersetzungstext" value={flow.replacement ?? ""} placeholder="Ersatz eingeben oder Löschen wählen" disabled={flow.disabled} onChange={e=>flow.changeReplacement(e.target.value)} /></label>
    <label className="text-replace-check"><Checkbox checked={flow.replacement===""} disabled={flow.disabled} onCheckedChange={value=>flow.changeReplacement(value===true?"":null)} />Leerer Ersatz · löschen</label>
    <Button size="sm" variant="secondary" disabled={flow.disabled || !flow.canPreview} onClick={()=>void flow.preview()}>Ersetzung prüfen</Button>
    {flow.plan && <section aria-label="Ersetzungsvorschau">
      <p>{flow.plan.selected.length} von {flow.plan.search.total} Treffern gewählt · {flow.plan.changedTargets} geänderte Textebenen</p>
      {flow.plan.search.unsupported.length>0 && <p>{flow.plan.search.unsupported.length} nicht unterstützte Textebenen bleiben ausgelassen.</p>}
      <div className="text-replace-changes" tabIndex={0} role="region" aria-label="Vorher- und Nachher-Texte">{flow.plan.changes.map(change=>{
        const target=flow.plan?.search.targets.find(t=>t.comp===change.comp && t.layer===change.layer);
        const ranges=flow.plan?.selected.filter(m=>m.comp===change.comp && m.layer===change.layer).map(m=>`${m.start+1}–${m.end}`).join(", ");
        return <div key={`${change.comp}:${change.layer}`}><strong>{target?.compName} / {target?.layerName}</strong><small>Gewählte Zeichen: {ranges}</small><span>Vorher</span><pre>{change.before.text}</pre><span>Nachher</span><pre>{change.after.text || "(leer)"}</pre></div>;
      })}</div>
      {flow.plan.changedTargets===0 ? <p role="status">Keine Änderung.</p> : <>
        <label className="text-replace-check"><Checkbox checked={flow.confirmed} disabled={flow.disabled} onCheckedChange={value=>flow.setConfirmed(value===true)} />Alle gezeigten Ersetzungen gemeinsam übernehmen</label>
        <Button size="sm" disabled={flow.disabled || !flow.confirmed} onClick={()=>void flow.apply()}>Ersetzungen anwenden</Button>
      </>}
      <Button size="sm" variant="ghost" disabled={flow.disabled} onClick={flow.editSelection}>Trefferwahl ändern</Button>
    </section>}
    <details><summary>Suchumfang und Grenzen</summary><p>Nur gespeicherter statischer Richtext. Textkeys, Source-Text-Expressions, Textanimatoren, gesperrte und nicht kanonische Texte werden ausgelassen. Treffer müssen innerhalb eines Zeichenstils liegen. Suche/Ersatz höchstens 256 Zeichen ohne Zeilenumbruch; maximal 2000 Ebenen, 64000 UTF-8-Bytes je Text und 256000 insgesamt. Grenzüberschreitung lehnt die ganze Suche ab. Keine Layout-/Glyphengarantie.</p></details>
    {flow.pending && <p role="status">Textsuche oder Ersetzung wird geprüft …</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
  </div>;
}
