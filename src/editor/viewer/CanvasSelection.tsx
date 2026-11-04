import { RotateCw, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { applyMatrix } from "./lib/geometry";
import type { CanvasSelectionProps } from "./types/canvas";

export function CanvasSelection({ layers, selected, width, height, scale, busy, onTransform }: CanvasSelectionProps) {
  const visible = layers.filter((layer) => selected.includes(layer.id));
  const primary = visible.length === 1 ? visible[0] : null;
  const quad = primary?.quad;
  const center = quad ? [(quad[0][0] + quad[2][0]) / 2, (quad[0][1] + quad[2][1]) / 2] : [0, 0];
  const top = quad ? [(quad[0][0] + quad[1][0]) / 2, (quad[0][1] + quad[1][1]) / 2] : [0, 0];
  const length = Math.hypot(top[0] - center[0], top[1] - center[1]) || 1;
  const rotate = [top[0] + (top[0] - center[0]) / length * 28 / scale, top[1] + (top[1] - center[1]) / length * 28 / scale];
  return <>
    <svg className="canvas-selection" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {visible.map((layer) => {
        const anchor = applyMatrix(layer.matrix, [layer.anchor[0], layer.anchor[1]]);
        return <g key={layer.id} data-editable={layer.editable}>
          <polygon points={layer.quad.map((p) => p.join(",")).join(" ")} />
          <circle cx={anchor[0]} cy={anchor[1]} r={3 / scale} />
          <path d={`M${anchor[0] - 6 / scale},${anchor[1]}h${12 / scale}M${anchor[0]},${anchor[1] - 6 / scale}v${12 / scale}`} />
        </g>;
      })}
      {primary?.editable && <line x1={top[0]} y1={top[1]} x2={rotate[0]} y2={rotate[1]} />}
    </svg>
    {primary?.editable && <>
      {primary.quad.map((point, index) => <IconButton key={index} className={`canvas-handle canvas-handle-${index}`} icon={<Square className="size-2.5" />} title={`Skalieren ${["oben links", "oben rechts", "unten rechts", "unten links"][index]}`} tooltip="Ziehen: um den Ankerpunkt skalieren. Shift: Seitenverhältnis beibehalten." disabled={busy} tabIndex={-1} aria-hidden
        style={{ left: `${100 * point[0] / width}%`, top: `${100 * point[1] / height}%` }} onPointerDown={(event) => onTransform(event, "scale")} />)}
      <IconButton className="canvas-handle canvas-rotate" icon={<RotateCw className="size-3" />} title="Drehen" tooltip="Ziehen: um den Ankerpunkt drehen. Shift: in 15°-Schritten." disabled={busy} tabIndex={-1} aria-hidden
        style={{ left: `${100 * rotate[0] / width}%`, top: `${100 * rotate[1] / height}%` }} onPointerDown={(event) => onTransform(event, "rotate")} />
    </>}
  </>;
}
