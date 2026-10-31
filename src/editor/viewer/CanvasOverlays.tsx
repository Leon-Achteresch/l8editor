import { drawBox } from "./lib/geometry";
import type { CanvasOverlaysProps } from "./types/canvas";

export function CanvasOverlays({ gesture, tool, color, width, height, guides, trackPoint }: CanvasOverlaysProps) {
  const box = gesture && (gesture.mode === "draw" || gesture.mode === "marquee") ? drawBox(gesture.start, gesture.current, gesture.mode === "draw" && gesture.shift) : null;
  return <svg className="canvas-overlays" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    {trackPoint && <g className="canvas-track-point"><rect x={trackPoint[0] - 16} y={trackPoint[1] - 16} width={32} height={32} /><path d={`M${trackPoint[0] - 24},${trackPoint[1]}h48M${trackPoint[0]},${trackPoint[1] - 24}v48`} /></g>}
    {guides.x !== undefined && <line className="canvas-snap-guide" x1={guides.x} x2={guides.x} y1={0} y2={height} />}
    {guides.y !== undefined && <line className="canvas-snap-guide" x1={0} x2={width} y1={guides.y} y2={guides.y} />}
    {box && (tool === "ellipse" && gesture?.mode === "draw"
      ? <ellipse className="canvas-draw-ghost" cx={box[0] + box[2] / 2} cy={box[1] + box[3] / 2} rx={box[2] / 2} ry={box[3] / 2} style={{ fill: color }} />
      : <rect className={gesture?.mode === "draw" ? "canvas-draw-ghost" : "canvas-marquee"} x={box[0]} y={box[1]} width={box[2]} height={box[3]} style={gesture?.mode === "draw" ? { fill: color } : undefined} />)}
  </svg>;
}
