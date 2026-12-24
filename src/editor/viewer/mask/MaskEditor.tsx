import { useEffect } from "react";
import { useMaskEditingStore } from "@/stores/mask-editing-store";
import { applyMatrix } from "../lib/geometry";
import type { Point } from "../types/scene";
import { useMaskEditing } from "./hooks/use-mask-editing";
import { outline } from "./lib/mask-shape";
import { MaskHandles } from "./MaskHandles";
import type { MaskEditorProps } from "./types/mask";
import "./mask-editor.css";

export function MaskEditor(props: MaskEditorProps) {
  const { layer, masks, width, height, scale } = props;
  const { surface, active, selected, shown, grab, release, grabPoint, move, end, cancel, keyDown } = useMaskEditing(props);
  const opening = useMaskEditingStore((state) => state.opening);
  const opened = useMaskEditingStore((state) => state.opened);
  useEffect(() => {
    if (!opening) return;
    surface.current?.focus();
    opened();
  }, [opening, opened, surface]);
  const project = (point: Point) => applyMatrix(layer.matrix, point);
  const path = outline(shown.shape, project);
  return <svg ref={surface} className="mask-editor" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${active.name} formen`} tabIndex={0}
    onPointerMove={move} onPointerUp={(event) => { void end(event); }} onPointerCancel={cancel} onDoubleClick={(event) => event.stopPropagation()} onKeyDown={keyDown}>
    <rect className="mask-backdrop" width={width} height={height} onPointerDown={release} />
    {masks.filter((mask) => mask !== active).map((mask) => <path key={mask.uid} className="mask-other" d={outline(mask.shape, project)} onPointerDown={(event) => grab(event, { kind: "move" }, mask)} />)}
    <path className="mask-fill" d={path} onPointerDown={(event) => grab(event, { kind: "move" })} />
    <path className="mask-halo" d={path} />
    <path className="mask-line" d={path} />
    <path className="mask-edge" d={path} onPointerDown={(event) => grab(event, { kind: "outline" })} />
    <MaskHandles shape={shown.shape} feather={shown.feather[0]} selected={selected} scale={scale} project={project} onGrab={grab} onPoint={grabPoint} />
  </svg>;
}
