import { Button } from "@/components/ui/button";
import { TransitionSample } from "./TransitionSample";
import { TRANSITION_NAMES } from "./lib/transition-catalog";
import type { TransitionTileProps } from "./types/transition-library";

export function TransitionTile({ kind, selected, standard, onSelect, onApply, onDragStart }: TransitionTileProps) {
  const name = TRANSITION_NAMES[kind];
  return <li>
    <Button variant="ghost" className="transition-tile" aria-label={standard ? `${name}, Standard` : name} aria-pressed={selected}
      onClick={() => onSelect(kind)} onDoubleClick={onApply} onPointerDown={(event) => onDragStart(event, kind)}>
      <TransitionSample kind={kind} />
      <span className="transition-tile-name">{name}{standard && <small>Standard</small>}</span>
    </Button>
  </li>;
}
