import { Checkbox } from "@/components/ui/checkbox";
import type { ExportMoreCompositionsProps } from "./types/export";

export function ExportMoreCompositions({ choices, chosen, disabled, onChange }: ExportMoreCompositionsProps) {
  return <fieldset className="export-more-compositions studio-scroll" disabled={disabled} aria-label="Weitere Kompositionen">
    {choices.map(({ id, name }) => <label key={id} className="studio-confirm">
      <Checkbox checked={chosen.includes(id)} disabled={disabled} onCheckedChange={(checked) => onChange(checked === true ? [...chosen, id] : chosen.filter((item) => item !== id))} />{name}
    </label>)}
  </fieldset>;
}
