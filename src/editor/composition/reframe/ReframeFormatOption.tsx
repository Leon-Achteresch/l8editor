import { Button } from "@/components/ui/button";
import type { ReframeFormatOptionProps } from "./types/reframe";

export function ReframeFormatOption({ format, selected, disabled, onToggle }: ReframeFormatOptionProps) {
  return <Button type="button" variant="outline" className="choice-card reframe-format" aria-pressed={selected} disabled={disabled} onClick={() => onToggle(format.id)}>
    <span className="reframe-shape" aria-hidden="true"><i style={{ aspectRatio: format.ratio }} data-wide={format.ratio >= 1} /></span>
    <strong>{format.id}</strong><small>{format.use}</small>
  </Button>;
}
