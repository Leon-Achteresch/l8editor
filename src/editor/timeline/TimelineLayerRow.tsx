import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { memo } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { LucideIcon } from "lucide-react";
import { Box, Camera, ChevronDown, ChevronRight, Film, Lightbulb, Square, Star, Type, Volume2 } from "lucide-react";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { blendModeLabel } from "../inspector/lib/property-labels";
import { TimelineSwitches } from "./TimelineSwitches";
import { TimelineLayerBar } from "./TimelineLayerBar";
import { layerLabelColor } from "./lib/layer-label";
import { usePeerMark } from "@/features/collab/hooks/use-peer-mark";
import type { TimelineLayerRowProps, TimelineRowStyle } from "./types/row";

const LAYER_ICONS: Record<string, LucideIcon> = { Text: Type, Shape: Star, Null: Square, Camera, Light: Lightbulb, Composition: Film, Audio: Volume2 };
const BLEND_MODES = ["Normal", "Multiply", "Screen", "Overlay", "Add", "Difference", "Soft Light", "Hard Light"];

export const TimelineLayerRow = memo(function TimelineLayerRow({ layer, index, alternate, complete, parentLabel, loadParents, selectedLayers, expanded, modes, grouped, duration, frameRate, busy, execute, cutMode, pendingCut, onCut, onExpand, onSelect }: TimelineLayerRowProps) {
  const selected = selectedLayers.includes(layer.id);
  const peer = usePeerMark(layer.id);
  const Icon = LAYER_ICONS[layer.type] ?? Box;
  const style: TimelineRowStyle = { "--layer-color": layerLabelColor(layer.label, layer.type) };
  return <div className="layer-timeline-row" data-clip={layer.id} data-peer={peer} data-layer-target={layer.id} data-grouped={grouped} data-alternate={alternate} data-selected={selected} style={style}>
    <div className="layer-info-cell">
      {complete ? <TimelineSwitches layer={layer} selectedLayers={selectedLayers} busy={busy} execute={execute} /> : <span />}
      <span className="layer-label-swatch" title={layer.label ?? layer.type} /><span className="layer-index">{layer.index ?? index + 1}</span>
      <IconButton className="layer-expand" icon={expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />} title={`${layer.name} Eigenschaften`} tooltip="Ebeneneigenschaften in der Timeline einblenden" aria-expanded={expanded} onClick={() => onExpand(layer.id, !expanded)} />
      <Button className="layer-name" {...guideAnchor("timeline.layer", layer.id)} variant="ghost" aria-pressed={selected} disabled={busy} onClick={(event) => onSelect(layer.id, event)}>
        <Icon size={12} aria-hidden="true" /><span title={layer.name}>{layer.name}</span>
      </Button>
      {!complete ? <span /> : modes ? <div className="layer-modes"><StudioSelect aria-label={`${layer.name} Füllmethode`} value={layer.blendMode ?? "Normal"} disabled={busy || layer.switches?.locked}
        onValueChange={(value) => { void execute("layer.setBlendMode", { layers: [layer.id], mode: value }); }} options={[...new Set([layer.blendMode ?? "Normal", ...BLEND_MODES])].map((mode) => ({ value: mode, label: blendModeLabel(mode) }))} /></div> : <TimelineSwitches layer={layer} selectedLayers={selectedLayers} busy={busy} execute={execute} extended />}
      {complete && <label className="layer-parent"><EffectcraftIcon kind="pickWhip" size={11} /><StudioSelect aria-label={`${layer.name} übergeordnete Ebene`} value={layer.parent ?? ""} disabled={busy || layer.switches?.locked}
        onValueChange={(value) => { void execute("layer.setParent", { layers: [layer.id], parent: value ? Number(value) : null }); }}
        options={{
          currentLabel: parentLabel ?? (layer.parent == null ? "Keine" : "Unbekannte Ebene"),
          load: () => loadParents(layer.id),
        }} /></label>}
    </div>
    <TimelineLayerBar moving={selected ? selectedLayers : undefined} cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} duration={duration} frameRate={frameRate} selected={selected} busy={busy} execute={execute} />
  </div>;
});
