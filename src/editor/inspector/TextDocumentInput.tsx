import { Input } from "@/components/ui/input";
import { RoundedNumberInput } from "@/components/interaction/RoundedNumberInput";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { readTextDocumentDraft } from "./lib/text-document";
import { changeTextDocumentDirection, textDocumentDirection } from "./lib/text-direction";
import type { TextDocumentInputProps } from "./types/text-document-input";
import "./text-document-input.css";

export function TextDocumentInput({ name, draft, busy, onChange }: TextDocumentInputProps) {
  const document = readTextDocumentDraft(draft);
  const change = (field: string, value: unknown) => {
    onChange((current) => {
      const latest = readTextDocumentDraft(current);
      return latest ? JSON.stringify({ ...latest, [field]: value }) : current;
    });
  };
  return <div className="text-document-input">
    {document && <MotionTextarea key="text" aria-label={name} rows={3} readOnly={busy} value={document.text} onChange={(event) => change("text", event.target.value)} />}
    {document && <MotionDisclosure key="format" title="Textformat" lazy>
      <div className="text-document-format">
        <label>Schrift<Input aria-label={`${name} Schrift`} readOnly={busy} value={document.font ?? "Inter"} onChange={(event) => change("font", event.target.value)} /></label>
        <label>Schnitt<Input aria-label={`${name} Schriftschnitt`} readOnly={busy} value={document.style ?? "Regular"} onChange={(event) => change("style", event.target.value)} /></label>
        <label>Größe<RoundedNumberInput aria-label={`${name} Schriftgröße`} min="0.01" step="any" readOnly={busy} value={document.size ?? 72} onChange={(event) => change("size", Number.isFinite(event.target.valueAsNumber) ? event.target.valueAsNumber : "")} /></label>
        <label className="text-document-format-wide">Ausrichtung<StudioSelect aria-label={`${name} Ausrichtung`} disabled={busy} value={document.justify ?? "Left"} onValueChange={(value) => change("justify", value)} options={[
          { value: "Left", label: "Links" }, { value: "Center", label: "Zentriert" }, { value: "Right", label: "Rechts" },
          { value: "JustifyLastLeft", label: "Blocksatz · letzte links" }, { value: "JustifyLastCenter", label: "Blocksatz · letzte mittig" },
          { value: "JustifyLastRight", label: "Blocksatz · letzte rechts" }, { value: "JustifyAll", label: "Blocksatz · alle Zeilen" },
        ]} /></label>
        <label className="text-document-format-wide">Schreibrichtung · gesamter Text<StudioSelect aria-label={`${name} Schreibrichtung`} disabled={busy} value={textDocumentDirection(document)} onValueChange={(value) => onChange((current) => changeTextDocumentDirection(current, value))} options={[
          { value: "Mixed", label: "Gemischt", disabled: true },
          { value: "Ltr", label: "Links nach rechts" }, { value: "Rtl", label: "Rechts nach links" },
        ]} /></label>
      </div>
    </MotionDisclosure>}
    <MotionDisclosure key="details" title="Dokumentdetails (JSON)" defaultOpen={!document} lazy>
      <MotionTextarea aria-label={`${name} Dokumentdetails`} rows={6} readOnly={busy} value={draft} onChange={(event) => onChange(event.target.value)} spellCheck={false} />
    </MotionDisclosure>
  </div>;
}
