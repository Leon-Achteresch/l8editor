import { useRef } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { EdgeReadout } from "./EdgeReadout";
import { FadeCurveShape } from "./FadeCurveShape";
import { TransitionForm } from "./TransitionForm";
import { useJoinDrag } from "./hooks/use-join-drag";
import { returnEdgeFocus } from "./lib/edge-focus";
import { formatEdgeDuration } from "./lib/edge-time";
import { TRANSITION_NAMES } from "./lib/transition-catalog";
import { transitionIcon } from "./lib/transition-icon";
import type { JoinedEdgeProps } from "./types/transitions";

const GRIPS = [{ grip: "before", label: "Anfang" }, { grip: "after", label: "Ende" }] as const;

export function JoinedEdge(props: JoinedEdgeProps) {
  const { clip, side, medium, start, end, edge, frameRate, disabled, execute } = props;
  const drag = useJoinDrag(props);
  const body = useRef<HTMLButtonElement>(null);
  const [from, to] = drag.range;
  const length = Math.max(end - start, Number.EPSILON);
  const kind = medium === "video" ? edge.kind ?? "dissolve" : undefined;
  const Icon = transitionIcon(kind, edge.direction);
  const name = `${kind ? TRANSITION_NAMES[kind] : "Audioblende"} am ${side === "start" ? "Anfang" : "Ende"} von ${clip.name}`;
  const total = drag.shares.before + drag.shares.after;
  return <Popover open={drag.open} onOpenChange={drag.setOpen}>
    <PopoverAnchor asChild>
      <span className="clip-join" data-medium={medium} data-disabled={disabled} style={{ left: `${(from - start) / length * 100}%`, width: `${(to - from) / length * 100}%` }}>
        <span className="clip-join-curves">
          <FadeCurveShape curve={edge.curve} side="end" medium={medium} />
          <FadeCurveShape curve={edge.curve} side="start" medium={medium} />
        </span>
        <IconButton ref={body} icon={<Icon aria-hidden="true" />} size="icon-xs" className="clip-join-body" title={name} tooltip={formatEdgeDuration(total, frameRate)} tooltipSide="top" aria-haspopup="dialog" aria-expanded={drag.open} aria-disabled={disabled} tabIndex={disabled ? -1 : 0}
          onClick={drag.onClick} {...drag.grip("move")} onLostPointerCapture={drag.grip("move").onPointerCancel} />
        {GRIPS.map(({ grip, label }) => <span key={grip} role="slider" tabIndex={disabled ? -1 : 0} className="clip-join-grip" data-grip={grip}
          aria-label={`${name}, ${label}`} aria-disabled={disabled} aria-valuemin={0} aria-valuenow={drag.shares[grip]} aria-valuetext={formatEdgeDuration(drag.shares[grip], frameRate)}
          {...drag.grip(grip)} onLostPointerCapture={drag.grip(grip).onPointerCancel} />)}
        {drag.dragging && <EdgeReadout seconds={total} frameRate={frameRate} align="center" />}
      </span>
    </PopoverAnchor>
    <PopoverContent className="w-64" onCloseAutoFocus={(event) => returnEdgeFocus(event, body.current)}>
      <TransitionForm clip={clip} side={side} medium={medium} edge={edge} frameRate={frameRate} disabled={disabled} execute={execute} onRemoved={() => drag.setOpen(false)} />
    </PopoverContent>
  </Popover>;
}
