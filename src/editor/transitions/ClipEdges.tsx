import { timelinePercent } from "../timeline/lib/timeline-scale";
import { FadeEdge } from "./FadeEdge";
import { JoinedEdge } from "./JoinedEdge";
import { clipMedia } from "./lib/clip-media";
import type { ClipEdgesProps, EdgeSide } from "./types/transitions";
import "./transitions.css";

const SIDES: EdgeSide[] = ["start", "end"];

export function ClipEdges({ clip, start, end, duration, frameRate, reachable, busy, rowClips, execute }: ClipEdgesProps) {
  const from = Math.max(0, start);
  const to = Math.min(duration, end);
  if (to <= from) return null;
  const locked = Boolean(clip.switches?.locked);
  const tolerance = 0.5 / frameRate;
  return <div className="clip-edges" data-layer-target={clip.id} style={{ left: `${timelinePercent(from, duration)}%`, width: `${timelinePercent(to - from, duration)}%` }}>
    {clipMedia(clip).flatMap((medium) => SIDES.map((side) => {
      const edges = medium === "video" ? clip.transitions : clip.audioTransitions;
      const outside = side === "start" ? clip.in < -tolerance : clip.out > duration + tolerance;
      const edge = outside ? undefined : edges?.[side] ?? undefined;
      const partner = rowClips?.find((other) => other.id === edge?.partner);
      const shared = { clip, side, medium, frameRate, disabled: busy || locked || Boolean(edge?.partnerLocked), execute, start: from, end: to };
      if (edge?.window && edge.partner !== null) {
        if (side === "end" && partner) return null;
        const moved = side === "start" ? start - clip.in : end - clip.out;
        return <JoinedEdge key={`${medium}:${side}`} {...shared} edge={edge} range={[edge.window[0] + moved, edge.window[1] + moved]} />;
      }
      const other = edges?.[side === "start" ? "end" : "start"]?.effective ?? 0;
      return <FadeEdge key={`${medium}:${side}`} {...shared} edge={edge} limit={Math.max(0, to - from - other)} reachable={reachable && !locked} />;
    }))}
  </div>;
}
