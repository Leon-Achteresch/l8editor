import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { clipReach } from "./lib/clip-reach";
import type { TimelineTrimHandlesProps } from "./types/row";

export function TimelineTrimHandles({ layer, duration, frameRate, busy, execute, drag, bounds, className, guided, handleStyle }: TimelineTrimHandlesProps) {
  const locked = busy || layer.switches?.locked;
  const frame = 1 / frameRate;
  const limits = {
    in: [Math.max(0, bounds?.start ?? 0), layer.out - frame],
    out: [layer.in + frame, Math.min(clipReach(layer, duration, frameRate), bounds?.end ?? Infinity)],
  };
  return (["in", "out"] as const).map((edge) => {
    const [min, max] = limits[edge];
    return <span key={edge} role="slider" tabIndex={locked ? -1 : 0} className={className} {...(guided ? guideAnchor(edge === "in" ? "timeline.layer.start" : "timeline.layer.end", layer.id) : {})}
      aria-label={`${layer.name} ${edge === "in" ? "Anfang" : "Ende"}`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={layer[edge]} aria-disabled={locked} style={handleStyle(edge)}
      onPointerDown={(event) => drag.begin(event, edge)} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onKeyDown={(event) => {
        if (locked || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const next = Math.max(min, Math.min(max, layer[edge] + (event.key === "ArrowLeft" ? -frame : frame)));
        void execute("layer.timing", { layers: [layer.id], [edge]: next, ...(edge === "out" && next > Math.max(duration, layer.out) && { extend: true }) });
      }} />;
  });
}
