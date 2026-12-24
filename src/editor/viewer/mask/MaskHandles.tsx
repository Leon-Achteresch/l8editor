import { shapeBounds } from "./lib/mask-shape";
import type { Point } from "../types/scene";
import type { MaskHandlesProps, TangentSide } from "./types/mask";

const POINT_SIZE = 9;
const TANGENT_RADIUS = 4;
const SCALE_SIZE = 9;
const SCALE_GAP = 16;
const FEATHER_GAP = 34;
const HIT_RADIUS = 11;
const CURSORS = ["nwse-resize", "nesw-resize", "nwse-resize", "nesw-resize"];

export function MaskHandles({ shape, feather, selected, scale, project, onGrab, onPoint, onConvert }: MaskHandlesProps) {
  const size = (pixels: number) => pixels / scale;
  const { left, top, right, bottom } = shapeBounds(shape);
  const corners: Point[] = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const middle = project([(left + right) / 2, (top + bottom) / 2]);
  const outward = (point: Point, gap: number): Point => {
    const length = Math.hypot(point[0] - middle[0], point[1] - middle[1]) || 1;
    return [point[0] + (point[0] - middle[0]) / length * size(gap), point[1] + (point[1] - middle[1]) / length * size(gap)];
  };
  const edge = project([right, (top + bottom) / 2]);
  const soft = outward(project([right + feather, (top + bottom) / 2]), FEATHER_GAP);
  const square = (point: Point, pixels: number) => ({ x: point[0] - size(pixels) / 2, y: point[1] - size(pixels) / 2, width: size(pixels), height: size(pixels) });
  const tangent = (index: number, side: TangentSide) => {
    const [x, y] = shape.vertices[index];
    const [dx, dy] = (side === "in" ? shape.in_tangents : shape.out_tangents)[index] ?? [0, 0];
    if (!dx && !dy) return null;
    const from = project([x, y]);
    const to = project([x + dx, y + dy]);
    return <g key={`${index}-${side}`} className="mask-tangent" onPointerDown={(event) => onGrab(event, { kind: "tangent", index, side })}>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      <circle className="mask-hit" cx={to[0]} cy={to[1]} r={size(HIT_RADIUS)} />
      <circle cx={to[0]} cy={to[1]} r={size(TANGENT_RADIUS)} />
    </g>;
  };
  return <>
    {corners.map((corner, index) => {
      const spot = outward(project(corner), SCALE_GAP);
      return <g key={index} className="mask-scale" data-handle="scale" style={{ cursor: CURSORS[index] }} onPointerDown={(event) => onGrab(event, { kind: "scale", corner, anchor: corners[(index + 2) % corners.length] })}>
        <circle className="mask-hit" cx={spot[0]} cy={spot[1]} r={size(HIT_RADIUS)} />
        <rect {...square(spot, SCALE_SIZE)} />
      </g>;
    })}
    <g className="mask-feather" data-handle="feather" onPointerDown={(event) => onGrab(event, { kind: "feather" })}>
      <title>Weiche Kante</title>
      <line x1={edge[0]} y1={edge[1]} x2={soft[0]} y2={soft[1]} />
      <circle className="mask-hit" cx={soft[0]} cy={soft[1]} r={size(HIT_RADIUS)} />
      <circle cx={soft[0]} cy={soft[1]} r={size(TANGENT_RADIUS + 1)} />
    </g>
    {selected.flatMap((index) => [tangent(index, "in"), tangent(index, "out")])}
    {shape.vertices.map((vertex, index) => {
      const spot = project(vertex);
      return <g key={index} className="mask-point" data-handle="point" data-selected={selected.includes(index) || undefined} onPointerDown={(event) => onPoint(event, index)}
        onDoubleClick={(event) => { event.stopPropagation(); onConvert(index); }}>
        <circle className="mask-hit" cx={spot[0]} cy={spot[1]} r={size(HIT_RADIUS)} />
        <rect {...square(spot, POINT_SIZE)} />
      </g>;
    })}
  </>;
}
