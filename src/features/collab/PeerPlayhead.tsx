import { usePeerPlayhead } from "./hooks/use-peer-playhead";
import type { PeerPlayheadProps } from "./types/view";

export function PeerPlayhead({ person, comp, duration }: PeerPlayheadProps) {
  const line = usePeerPlayhead(person.id, comp, duration);
  return <div ref={line} className="peer-playhead" data-peer={person.color}><span>{person.name}</span></div>;
}
