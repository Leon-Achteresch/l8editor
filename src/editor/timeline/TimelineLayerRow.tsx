import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { LucideIcon } from "lucide-react";
import { Box, Camera, ChevronDown, ChevronRight, Film, Lightbulb, Square, Star, Type, Volume2 } from "lucide-react";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { TimelineSwitches } from "./TimelineSwitches";
import { TimelineLayerBar } from "./TimelineLayerBar";
import { layerLabelColor } from "./lib/layer-label";
import { layerParentOptions } from "./lib/layer-parent-options";
import type { TimelineLayerRowProps, TimelineRowStyle } from "./types/row";

const LAYER_ICONS: Record<string, LucideIcon> = { Text: Type, Shape: Star, Null: Square, Camera, Light: Lightbulb, Composition: Film, Audio: Volume2 };
const BLEND_MODES = ["Normal", "Multiply", "Screen", "Overlay", "Add", "Difference", "Soft Light", "Hard Light"];

export function TimelineLayerRow({ layer, index, parentIndex, layers, selectedLayers, expanded, modes, duration, frameRate, busy, execute, cutMode, pendingCut, onCut, onExpand }: TimelineLayerRowProps) {
  const selected = selectedLayers.includes(layer.id);
  const Icon = LAYER_ICONS[layer.type] ?? Box;
  const style: TimelineRowStyle = { "--layer-color": layerLabelColor(layer.label, layer.type) };
  return <div className="layer-timeline-row" data-selected={selected} style={style}>
    <div className="layer-info-cell">
      <TimelineSwitches layer={layer} selectedLayers={selectedLayers} busy={busy} execute={execute} />
      <span className="layer-label-swatch" title={layer.label ?? layer.type} /><span className="layer-index">{layer.index ?? index + 1}</span>
      <IconButton className="layer-expand" icon={expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />} title={`${layer.name} Eigenschaften`} tooltip="Ebeneneigenschaften in der Timeline einblenden" aria-expanded={expanded} onClick={onExpand} />
      <Button className="layer-name" variant="ghost" aria-pressed={selected} disabled={busy} onClick={(event) => {
        const toggle = event.metaKey || event.ctrlKey;
        let selection = [layer.id];
        if (toggle) selection = selected ? selectedLayers.filter((id) => id !== layer.id) : [...selectedLayers, layer.id];
        if (event.shiftKey && selectedLayers.length) {
          const anchor = layers.findIndex((item) => item.id === selectedLayers[0]);
          selection = layers.slice(Math.min(anchor, index), Math.max(anchor, index) + 1).map((item) => item.id);
        }
        void execute("layer.select", { layers: selection });
      }}><Icon size={12} aria-hidden="true" /><span title={layer.name}>{layer.name}</span></Button>
      {modes ? <div className="layer-modes"><StudioSelect aria-label={`${layer.name} Füllmethode`} value={layer.blendMode ?? "Normal"} disabled={busy || layer.switches?.locked}
        onValueChange={(value) => { void execute("layer.setBlendMode", { layers: [layer.id], mode: value }); }} options={[...new Set([layer.blendMode ?? "Normal", ...BLEND_MODES])].map((mode) => ({ value: mode, label: mode }))} /></div> : <TimelineSwitches layer={layer} selectedLayers={selectedLayers} busy={busy} execute={execute} extended />}
      <label className="layer-parent"><EffectcraftIcon kind="pickWhip" size={11} /><StudioSelect aria-label={`${layer.name} übergeordnete Ebene`} value={layer.parent ?? ""} disabled={busy || layer.switches?.locked}
        onValueChange={(value) => { void execute("layer.setParent", { layers: [layer.id], parent: value ? Number(value) : null }); }}
        options={{
          currentLabel: parentIndex === undefined ? (layer.parent == null ? "Keine" : "Unbekannte Ebene") : `${parentIndex + 1}. ${layers[parentIndex].name}`,
          load: () => [{ value: "", label: "Keine" }, ...layerParentOptions(layers, layer.id).map(item => ({ value: item.id, label: `${item.index}. ${item.name}` }))],
        }} /></label>
    </div>
    <TimelineLayerBar cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} duration={duration} frameRate={frameRate} selected={selected} busy={busy} execute={execute} />
  </div>;
}
