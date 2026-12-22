import { Input } from "@/components/ui/input";
import { Grid2X2, Magnet, Maximize, Minus, Plus } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { AlignPopover } from "./align/AlignPopover";
import type { CanvasToolbarProps } from "./types/canvas";
import "./canvas-toolbar.css";

export function CanvasToolbar({ color, onColor, scale, onZoom, grid, onGrid, snapping, onSnapping, selectedLayers, busy, execute }: CanvasToolbarProps) {
  return <div className="canvas-toolbar" role="toolbar" aria-label="Vorschau-Einstellungen">
    <label className="canvas-color" title="Farbe für neue Formen und Texte"><span>Füllung</span><Input type="color" aria-label="Füllfarbe für neue Elemente" value={color} onChange={(event) => onColor(event.target.value)} /></label>
    <div className="canvas-tool-group canvas-view-tools">
      <AlignPopover selectedLayers={selectedLayers} busy={busy} execute={execute} />
      <IconButton icon={<Magnet size={14} />} term="snapping" title="Einrasten" tooltip="An Kanten und Mittelpunkten ausrichten. Alt: vorübergehend aussetzen." aria-pressed={snapping} onClick={onSnapping} />
      <IconButton icon={<Grid2X2 size={14} />} term="grid" title="Raster" tooltip="Raster in der Arbeitsfläche anzeigen" aria-pressed={grid} onClick={onGrid} />
      <IconButton icon={<Minus size={14} />} title="Verkleinern" tooltip="Ansicht verkleinern" disabled={scale <= .02} onClick={() => onZoom(1 / 1.25)} />
      <output className="canvas-zoom" aria-label="Vergrößerung">{Math.round(scale * 100)}%</output>
      <IconButton icon={<Plus size={14} />} title="Vergrößern" tooltip="Ansicht vergrößern" disabled={scale >= 8} onClick={() => onZoom(1.25)} />
      <IconButton icon={<Maximize size={14} />} title="Einpassen" tooltip="F · Komposition vollständig anzeigen" onClick={() => onZoom(null)} />
    </div>
  </div>;
}
