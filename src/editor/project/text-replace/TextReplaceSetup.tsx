import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { TextReplaceCompPicker } from "./TextReplaceCompPicker";
import { MAX_TEXT_REPLACE_CHARS, validLiteral } from "./lib/text-replace";
import { replacementStatus } from "./lib/text-replace-view";
import type { TextReplaceSetupProps } from "./types/text-replace";

export function TextReplaceSetup({ comps,flow }: TextReplaceSetupProps) {
  const id=useId(); const deleting=flow.replacement==="";
  const needleInvalid=flow.needle.length>0 && !validLiteral(flow.needle,true);
  const status=replacementStatus(flow.replacement,flow.replacement!==null && validLiteral(flow.replacement,false),MAX_TEXT_REPLACE_CHARS);
  return <fieldset className="text-replace-setup" disabled={flow.disabled}>
    <TextReplaceCompPicker comps={comps} selected={flow.comps} disabled={flow.disabled} onToggle={flow.toggleComp} />
    <form className="text-replace-field" role="search" aria-label="Text suchen" noValidate onSubmit={event=>{event.preventDefault();if(flow.canSearch)void flow.find();}}>
      <label htmlFor={`${id}-needle`}>Suchtext</label>
      <div className="text-replace-inline">
        <Input id={`${id}-needle`} value={flow.needle} aria-invalid={needleInvalid || undefined} aria-describedby={`${id}-needle-hint`} autoComplete="off" spellCheck={false} onChange={event=>flow.changeNeedle(event.target.value)} />
        <Button type="submit" size="sm" variant="secondary" disabled={flow.disabled || !flow.canSearch}>Text suchen</Button>
      </div>
      <p className="text-replace-hint" id={`${id}-needle-hint`} data-tone={needleInvalid ? "danger" : "muted"}>{needleInvalid ? `Höchstens ${MAX_TEXT_REPLACE_CHARS} Zeichen ohne Zeilenumbruch.` : "Wörtlich, Groß-/Kleinschreibung zählt."}</p>
    </form>
    <div className="text-replace-field">
      <label htmlFor={`${id}-replacement`}>Ersetzen durch</label>
      <Input id={`${id}-replacement`} value={flow.replacement ?? ""} disabled={flow.disabled || deleting} placeholder={deleting ? "Treffer werden gelöscht" : undefined}
        aria-invalid={status.tone==="danger" || undefined} aria-describedby={`${id}-replacement-hint`} autoComplete="off" spellCheck={false}
        onChange={event=>flow.changeReplacement(event.target.value || null)} />
      <label className="text-replace-check"><Checkbox checked={deleting} onCheckedChange={value=>flow.changeReplacement(value===true ? "" : null)} />Leerer Ersatz · löschen</label>
      <p className="text-replace-hint" id={`${id}-replacement-hint`} data-tone={status.tone}>{status.text}</p>
    </div>
    <MotionDisclosure className="text-replace-limits" title="Umfang und Grenzen">
      <ul>
        <li>Nur gespeicherter statischer Richtext direkter Textebenen, keine Unterkompositionen.</li>
        <li>Ausgelassen: Text-Keyframes, Source-Text-Expressions, Textanimatoren, gesperrte und nicht kanonische Texte.</li>
        <li>Treffer liegen in einem Zeichenstil; der Ersatz übernimmt ihn.</li>
        <li>Höchstens 32 Kompositionen, 2000 Ebenen, 128 Textebenen, 200 Treffer, 64000 Bytes je Text und 256000 insgesamt. Überschreitung lehnt die ganze Suche ab.</li>
        <li>Keine Layout-, Umbruch- oder Glyphengarantie.</li>
      </ul>
    </MotionDisclosure>
  </fieldset>;
}
