import { useMemo } from "react";
import { useHalftoneTime } from "./hooks/use-halftone-time";
import { halftone, halftoneSize } from "./lib/halftone";
import { HALFTONE_PICTURES } from "./lib/halftone-pictures";
import type { StudioHalftoneProps } from "./types/halftone";
import "./studio-halftone.css";

const COLUMNS = 32;

export function StudioHalftone({ picture, columns = COLUMNS, playing = false }: StudioHalftoneProps) {
  const time = useHalftoneTime(playing);
  const strokes = useMemo(() => halftone(HALFTONE_PICTURES[picture], columns, time), [picture, columns, time]);
  const { width, height } = halftoneSize(columns);
  return <svg className="studio-halftone" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    {strokes.map(({ key, accent, width: dot, path }) => <path key={key} data-accent={accent || undefined} strokeWidth={dot} d={path} />)}
  </svg>;
}
