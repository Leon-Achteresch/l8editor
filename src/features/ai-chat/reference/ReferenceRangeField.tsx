import { Slider } from "@/components/ui/slider";
import { clock } from "./lib/reference-format";
import { MIN_RANGE_SECONDS, slideRange } from "./lib/reference-range";
import type { ReferenceRangeFieldProps } from "./types/reference-panel";

const STEP = 0.1;

export function ReferenceRangeField({ duration, range, onChange }: ReferenceRangeFieldProps) {
  return <div className="ai-reference-range">
    <span>Ausschnitt</span>
    <span className="ai-reference-times">{clock(range.start)}–{clock(range.end)}</span>
    <Slider aria-label="Ausschnitt" min={0} max={duration} step={STEP} minStepsBetweenThumbs={MIN_RANGE_SECONDS / STEP} value={[range.start, range.end]} onValueChange={(values) => onChange(slideRange(range, values))} />
  </div>;
}
