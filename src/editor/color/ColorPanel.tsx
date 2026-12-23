import { Columns2, FolderOpen, X } from "lucide-react";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useToolAction } from "../tools/hooks/use-tool-action";
import { ColorSlider } from "./ColorSlider";
import { useColorCorrection } from "./hooks/use-color-correction";
import { chooseLut } from "./lib/choose-lut";
import { COLOR_CONTROLS, LIGHT_CONTROLS, LUT_STRENGTH } from "./lib/color-controls";
import { lutName } from "./lib/color-state";
import type { ColorControl, ColorPanelProps } from "./types/color";
import "./color-panel.css";

export function ColorPanel({ comp, project, active, playing, revision, execute, onCompare }: ColorPanelProps) {
  const layers = comp?.layers.filter((layer) => project?.selectedLayers.includes(layer.id) && !layer.audioOnly && !["Null", "Camera", "Light"].includes(layer.type)) ?? [];
  const ids = layers.filter((layer) => !layer.switches?.locked && layer.switches?.video !== false).map((layer) => layer.id);
  const color = useColorCorrection({ comp: comp?.id ?? 0, layers: ids, time: project?.time ?? 0, active: active && ids.length > 0 && !playing, revision, execute });
  const lut = useToolAction();
  const { state } = color;
  if (!ids.length) return <p className="studio-note color-empty">{!layers.length ? "Wähle einen Clip im Bild aus." : layers.every((layer) => layer.switches?.locked) ? "Dieser Clip ist gesperrt." : "Dieser Clip ist ausgeblendet."}</p>;
  if (color.failed && !state) return <p role="alert" className="studio-error color-empty">Die Farbwerte konnten nicht geladen werden. <Button size="sm" variant="outline" onClick={color.reload}>Erneut laden</Button></p>;
  const slider = (control: ColorControl) => <ColorSlider key={control.id} control={control} value={color.draft[control.id] ?? state?.values[control.id] ?? control.initial}
    animated={Boolean(state?.animated.includes(control.id))} disabled={!state || playing} onChange={color.change} />;
  const setLut = (path: string | null) => lut.run(async () => {
    if (!await execute("color.adjust", { comp: comp?.id, layers: ids, lut: path })) throw new Error("Diese Datei ist keine lesbare LUT.");
  }, "Die LUT konnte nicht geladen werden.");
  const pick = () => lut.run(async () => {
    const path = await chooseLut();
    if (path && !await execute("color.adjust", { comp: comp?.id, layers: ids, lut: path })) throw new Error("Diese Datei ist keine lesbare LUT.");
  }, "Die LUT konnte nicht geladen werden.");
  return <div className="color-panel">
    <p className="studio-note" title={layers.map((layer) => layer.name).join(", ")}>{ids.length === 1 ? layers.find((layer) => layer.id === ids[0])?.name : `${ids.length} Clips`}</p>
    <section aria-label="Licht"><h3>Licht</h3>{LIGHT_CONTROLS.map(slider)}</section>
    <section aria-label="Farbe"><h3>Farbe</h3>{COLOR_CONTROLS.map(slider)}</section>
    <section aria-label="LUT">
      <h3><GlossaryTerm id="lut">LUT</GlossaryTerm></h3>
      <div className="color-lut">
        <Button size="sm" variant="outline" disabled={playing || lut.pending} onClick={() => void pick()}><FolderOpen size={13} aria-hidden="true" /><span>{state?.lut ? lutName(state.lut) : "LUT wählen …"}</span></Button>
        {state?.lut && <IconButton size="icon-sm" icon={<X size={13} />} title="LUT entfernen" tooltip="LUT entfernen" disabled={playing || lut.pending} onClick={() => void setLut(null)} />}
      </div>
      {state?.lut && slider(LUT_STRENGTH)}
      {lut.error && <p role="alert" className="studio-error">{lut.error}</p>}
    </section>
    <div className="studio-actions">
      <Button size="sm" variant="outline" disabled={!state?.present || playing} onClick={onCompare}><Columns2 size={13} aria-hidden="true" />Vorher und nachher</Button>
      <Button size="sm" variant="ghost" disabled={!state?.present || playing} onClick={() => { void execute("color.reset", { comp: comp?.id, layers: ids }); }}>Zurücksetzen</Button>
    </div>
  </div>;
}
