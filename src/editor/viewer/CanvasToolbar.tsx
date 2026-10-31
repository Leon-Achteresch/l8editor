import { Circle, Crosshair, Grid2X2, Hand, Magnet, Maximize, Minus, MousePointer2, Plus, Square, Type } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import type { CanvasToolbarProps } from "./types/canvas";

export function CanvasToolbar({ tool, onTool, busy, color, onColor, scale, onZoom, grid, onGrid, snapping, onSnapping, canTrack }: CanvasToolbarProps) {
  return <div className="canvas-toolbar" role="toolbar" aria-label="Vorschau-Werkzeuge">
    <div className="canvas-tool-group">
      <IconButton icon={<MousePointer2 size={15} />} title="Auswählen" tooltip="V · Klicken und ziehen. Alt: durch überlagerte Ebenen wechseln." aria-pressed={tool === "select"} disabled={busy} onClick={() => onTool("select")} />
      <IconButton icon={<Hand size={15} />} title="Hand" tooltip="H · Ansicht verschieben" aria-pressed={tool === "hand"} onClick={() => onTool("hand")} />
      <IconButton icon={<Type size={15} />} title="Text" tooltip="T · In die Komposition klicken, um Text zu erstellen oder zu bearbeiten." aria-pressed={tool === "text"} disabled={busy} onClick={() => onTool("text")} />
      <IconButton icon={<Square size={15} />} title="Rechteck" tooltip="Q · Eine Form aufziehen. Shift: Quadrat." aria-pressed={tool === "rect"} disabled={busy} onClick={() => onTool("rect")} />
      <IconButton icon={<Circle size={15} />} title="Ellipse" tooltip="Eine Form aufziehen. Shift: Kreis." aria-pressed={tool === "ellipse"} disabled={busy} onClick={() => onTool("ellipse")} />
      <IconButton icon={<Crosshair size={15} />} title="Bewegung verfolgen" tooltip="Eine Zielebene auswählen, dann ein markantes Detail im Video anklicken. Die Ebene folgt diesem Detail." aria-pressed={tool === "track"} disabled={busy || !canTrack} onClick={() => onTool("track")} />
    </div>
    <label className="canvas-color" title="Farbe für neue Formen und Texte"><span>Füllung</span><input type="color" aria-label="Füllfarbe für neue Elemente" value={color} onChange={(event) => onColor(event.target.value)} /></label>
    <div className="canvas-tool-group canvas-view-tools">
      <IconButton icon={<Magnet size={14} />} title="Einrasten" tooltip="An Kanten und Mittelpunkten ausrichten. Alt: vorübergehend aussetzen." aria-pressed={snapping} onClick={onSnapping} />
      <IconButton icon={<Grid2X2 size={14} />} title="Raster" tooltip="Raster in der Arbeitsfläche anzeigen" aria-pressed={grid} onClick={onGrid} />
      <IconButton icon={<Minus size={14} />} title="Verkleinern" tooltip="Ansicht verkleinern" disabled={scale <= .02} onClick={() => onZoom(1 / 1.25)} />
      <output className="canvas-zoom" aria-label="Vergrößerung">{Math.round(scale * 100)}%</output>
      <IconButton icon={<Plus size={14} />} title="Vergrößern" tooltip="Ansicht vergrößern" disabled={scale >= 8} onClick={() => onZoom(1.25)} />
      <IconButton icon={<Maximize size={14} />} title="Einpassen" tooltip="F · Komposition vollständig anzeigen" onClick={() => onZoom(null)} />
    </div>
  </div>;
}
