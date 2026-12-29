import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { useGradientInput } from "./hooks/use-gradient-input";
import { gradientColorHex, gradientPreview, gradientPercent } from "./lib/gradient";
import type { GradientInputProps } from "./types/gradient-input";
import "./gradient-input.css";

export function GradientInput(props: GradientInputProps) {
  const { name, draft, busy, onChange }=props;
  const { gradient, colorSelection, opacitySelection, setColorIndex, setOpacityIndex, setColor, setOpacity, addColor, addOpacity, removeColor, removeOpacity }=useGradientInput(props);
  const color=gradient?.colors[colorSelection], opacity=gradient?.opacities[opacitySelection];
  return <div className="gradient-input">
    {gradient && <>
      <div className="gradient-input-preview" role="img" aria-label={`${name} Verlaufsvorschau`}><span style={{background:gradientPreview(gradient)}} /></div>
      <MotionDisclosure title="Verlauf bearbeiten" lazy>
        <div className="gradient-input-stops">
          <div className="gradient-input-select"><StudioSelect aria-label={`${name} Farbstopp`} disabled={busy || !color} value={colorSelection} onValueChange={value=>setColorIndex(Number(value))} options={gradient.colors.map(([position],index)=>({value:index,label:`Farbe ${index+1} · ${position===""?"…":Math.round(position*100)} %`}))} />
            <IconButton icon={<Plus size={13}/>} title={`${name} Farbstopp hinzufügen`} tooltip="Neuen Farbstopp hinzufügen" size="icon-xs" disabled={busy} onClick={addColor}/>
            <IconButton icon={<Trash2 size={13}/>} title={`${name} Farbstopp entfernen`} tooltip="Ausgewählten Farbstopp entfernen" size="icon-xs" disabled={busy || !color} onClick={removeColor}/></div>
          {color && <div className="gradient-input-fields">
            <label>Position (%)<Input aria-label={`${name} Farbposition`} type="number" min={0} max={100} step="any" readOnly={busy} value={gradientPercent(color[0])} onChange={event=>setColor("position",Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber/100:"")}/></label>
            <label>Farbe<Input aria-label={`${name} Stoppfarbe`} type="color" disabled={busy} value={gradientColorHex(color[1])} onChange={event=>setColor("color",event.target.value)}/></label>
            <label><GlossaryTerm side="left">Alpha (%)</GlossaryTerm><Input aria-label={`${name} Farbalpha`} type="number" min={0} max={100} step="any" readOnly={busy} value={gradientPercent(color[1][3])} onChange={event=>setColor("alpha",Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber/100:"")}/></label>
          </div>}
          <MotionDisclosure title={<GlossaryTerm side="left">Deckkraftstopps</GlossaryTerm>} lazy>
            <div className="gradient-input-select"><StudioSelect aria-label={`${name} Deckkraftstopp`} disabled={busy || !opacity} value={opacitySelection} onValueChange={value=>setOpacityIndex(Number(value))} options={gradient.opacities.map(([position],index)=>({value:index,label:`Deckkraft ${index+1} · ${position===""?"…":Math.round(position*100)} %`}))}/>
              <IconButton icon={<Plus size={13}/>} title={`${name} Deckkraftstopp hinzufügen`} tooltip="Neuen Deckkraftstopp hinzufügen" size="icon-xs" disabled={busy} onClick={addOpacity}/>
              <IconButton icon={<Trash2 size={13}/>} title={`${name} Deckkraftstopp entfernen`} tooltip="Ausgewählten Deckkraftstopp entfernen" size="icon-xs" disabled={busy || !opacity} onClick={removeOpacity}/></div>
            {opacity && <div className="gradient-input-fields">
              <label>Position (%)<Input aria-label={`${name} Deckkraftposition`} type="number" min={0} max={100} step="any" readOnly={busy} value={gradientPercent(opacity[0])} onChange={event=>setOpacity("position",Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber/100:"")}/></label>
              <label><GlossaryTerm side="left">Deckkraft (%)</GlossaryTerm><Input aria-label={`${name} Stoppdeckkraft`} type="number" min={0} max={100} step="any" readOnly={busy} value={gradientPercent(opacity[1])} onChange={event=>setOpacity("alpha",Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber/100:"")}/></label>
            </div>}
          </MotionDisclosure>
        </div>
      </MotionDisclosure>
    </>}
    <MotionDisclosure title="Verlaufsdetails (JSON)" defaultOpen={!gradient} lazy>
      <MotionTextarea aria-label={name} rows={6} readOnly={busy} value={draft} onChange={event=>onChange(event.target.value)} spellCheck={false}/>
    </MotionDisclosure>
  </div>;
}
