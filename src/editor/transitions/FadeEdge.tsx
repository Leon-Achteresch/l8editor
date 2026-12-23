import { useRef } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { EdgeReadout } from "./EdgeReadout";
import { FadeCurveShape } from "./FadeCurveShape";
import { TransitionForm } from "./TransitionForm";
import { useFadeHandle } from "./hooks/use-fade-handle";
import { returnEdgeFocus } from "./lib/edge-focus";
import { formatEdgeDuration } from "./lib/edge-time";
import { TRANSITION_NAMES } from "./lib/transition-catalog";
import { transitionIcon } from "./lib/transition-icon";
import type { FadeEdgeProps } from "./types/transitions";

const DEFAULT_CURVE = "linear";

export function FadeEdge(props: FadeEdgeProps) {
  const { clip, side, medium, start, end, edge, limit, frameRate, disabled, reachable, execute } = props;
  const handle = useFadeHandle(props);
  const knob = useRef<HTMLSpanElement>(null);
  const share = end > start ? Math.min(1, handle.length / (end - start)) * 100 : 0;
  const kind = medium === "video" ? edge?.kind ?? "dissolve" : undefined;
  const Icon = transitionIcon(kind, edge?.direction);
  const name = `${clip.name} ${side === "start" ? "einblenden" : "ausblenden"} (${medium === "video" ? "Bild" : "Ton"})`;
  return <>
    {handle.length > 0 && <span className="clip-fade" data-side={side} style={{ width: `${share}%` }}>
      <FadeCurveShape curve={edge?.curve ?? DEFAULT_CURVE} side={side} medium={medium} />
      {kind && kind !== "dissolve" && <Icon className="clip-fade-icon" size={10} aria-hidden="true" />}
    </span>}
    {(reachable || handle.dragging || handle.open || Boolean(edge)) && <Popover open={handle.open} onOpenChange={handle.setOpen}>
      <PopoverAnchor asChild>
        <span ref={knob} role="slider" tabIndex={disabled ? -1 : 0} className="clip-fade-handle" data-side={side} data-medium={medium} data-active={Boolean(edge)}
          aria-label={name} aria-disabled={disabled} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={handle.length} aria-valuetext={formatEdgeDuration(handle.length, frameRate)}
          title={edge ? `${kind ? TRANSITION_NAMES[kind] : "Audioblende"}: ziehen ändert die Dauer, Klick öffnet die Einstellungen` : `Ziehen zum ${side === "start" ? "Einblenden" : "Ausblenden"} (${medium === "video" ? "Bild" : "Ton"})`}
          style={{ [side === "start" ? "left" : "right"]: `max(var(--clip-edge-inset), ${share}%)` }}
          onPointerDown={handle.onPointerDown} onPointerMove={handle.onPointerMove} onPointerUp={handle.onPointerUp}
          onPointerCancel={handle.onPointerCancel} onLostPointerCapture={handle.onPointerCancel} onKeyDown={handle.onKeyDown}>
          {handle.dragging && <EdgeReadout seconds={handle.length} frameRate={frameRate} align={side} />}
        </span>
      </PopoverAnchor>
      {edge && <PopoverContent className="w-64" align={side} onCloseAutoFocus={(event) => returnEdgeFocus(event, knob.current)}>
        <TransitionForm clip={clip} side={side} medium={medium} edge={edge} frameRate={frameRate} disabled={disabled} execute={execute} onRemoved={() => handle.setOpen(false)} />
      </PopoverContent>}
    </Popover>}
  </>;
}
