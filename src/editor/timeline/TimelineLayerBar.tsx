import { MotionButton } from "@/components/interaction/MotionButton";
import { useLayerBar } from "./hooks/use-layer-bar";
import type { TimelineLayerBarProps } from "./types/row";

export function TimelineLayerBar(props: TimelineLayerBarProps) {
  const { layer, duration, frameRate, selected, busy, execute } = props;
  const drag = useLayerBar(props);
  const start = Math.max(0, drag.start);
  const end = Math.min(duration, drag.endTime);
  return <div className="layer-time-cell" data-selected={selected}>
    <MotionButton className="layer-duration-bar" aria-label={`${layer.name} verschieben`} aria-pressed={selected}
      disabled={busy || layer.switches?.locked} style={{ left: `${start / duration * 100}%`, width: `${Math.max(0, end - start) / duration * 100}%` }}
      onPointerDown={(event) => drag.begin(event, "move")} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onClick={() => { if (!drag.moved.current) void execute("layer.select", { layers: [layer.id] }); }}
      onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const delta = (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 10 : 1) / frameRate;
        void execute("layer.timing", { layers: [layer.id], delta });
      }}><span>{layer.name}</span></MotionButton>
    {(["in", "out"] as const).map((edge) => <span key={edge} role="slider" tabIndex={busy || layer.switches?.locked ? -1 : 0}
      className="layer-trim-handle" aria-label={`${layer.name} ${edge === "in" ? "Anfang" : "Ende"}`} aria-valuemin={edge === "in" ? 0 : layer.in + 1 / frameRate}
      aria-valuemax={edge === "in" ? layer.out - 1 / frameRate : duration} aria-valuenow={layer[edge]} aria-disabled={busy || layer.switches?.locked}
      style={{ left: `${(edge === "in" ? start : end) / duration * 100}%` }}
      onPointerDown={(event) => drag.begin(event, edge)} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
      onKeyDown={(event) => {
        if (busy || layer.switches?.locked || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const value = layer[edge] + (event.key === "ArrowLeft" ? -1 : 1) / frameRate;
        const min = edge === "in" ? 0 : layer.in + 1 / frameRate;
        const max = edge === "in" ? layer.out - 1 / frameRate : duration;
        void execute("layer.timing", { layers: [layer.id], [edge]: Math.max(min, Math.min(max, value)) });
      }} />)}
  </div>;
}
