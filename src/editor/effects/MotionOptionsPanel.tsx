import { DirectionPicker } from "./DirectionPicker";
import { OptionSelect } from "./OptionSelect";
import { OptionSlider } from "./OptionSlider";
import { durationRange, EASE_LABELS, formatPercent, formatSeconds, ORDER_LABELS, ORDERS, PLACE_LABELS, PLACES, UNIT_LABELS, UNITS } from "./lib/motion-options";
import type { MotionOptionsPanelProps } from "./types/motion-preset";

export function MotionOptionsPanel({ preset, options, layerCount, onChange }: MotionOptionsPanelProps) {
  return <div className="motion-options" role="group" aria-label={`${preset.name} einstellen`}>
    {options.direction && preset.directions.length > 1 && <div className="motion-option"><span aria-hidden="true">Richtung</span>
      <DirectionPicker directions={preset.directions} value={options.direction} entering={preset.mode === "in"} onChange={(direction) => onChange({ direction })} /></div>}
    {options.duration !== null && <OptionSlider label={preset.mode === "loop" ? "Durchlauf" : "Dauer"} value={options.duration} {...durationRange(preset)} format={formatSeconds} onChange={(duration) => onChange({ duration })} />}
    {preset.strength && <OptionSlider label="Stärke" value={options.strength} min={0.2} max={2} step={0.1} format={formatPercent} onChange={(strength) => onChange({ strength })} />}
    {options.stagger !== null && <OptionSlider label="Versatz" value={options.stagger} min={0} max={1} step={0.05} format={formatPercent} onChange={(stagger) => onChange({ stagger })} />}
    {layerCount > 1 && options.duration !== null && <OptionSlider label="Je Ebene" value={options.layerOffset} min={0} max={1} step={0.02} format={formatSeconds} onChange={(layerOffset) => onChange({ layerOffset })} />}
    {options.ease && <OptionSelect label="Verlauf" value={options.ease} labels={EASE_LABELS} choices={preset.eases} onChange={(ease) => onChange({ ease })} />}
    {options.unit && <OptionSelect label="Einheit" value={options.unit} labels={UNIT_LABELS} choices={UNITS} onChange={(unit) => onChange({ unit })} />}
    {options.unit && <OptionSelect label="Folge" value={options.order} labels={ORDER_LABELS} choices={ORDERS} onChange={(order) => onChange({ order })} />}
    {options.place && <OptionSelect label="Beginn" value={options.place} labels={PLACE_LABELS} choices={PLACES} onChange={(place) => onChange({ place })} />}
  </div>;
}
