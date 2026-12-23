import { useRef } from "react";
import { timelinePercent } from "@/editor/timeline/lib/timeline-scale";
import { PeerPlayhead } from "./PeerPlayhead";
import { PeerPointer } from "./PeerPointer";
import { usePeerPointers } from "./hooks/use-peer-pointers";
import { usePeers } from "./hooks/use-peers";
import { TIMELINE_AREA } from "./lib/locate-pointer";
import type { PeerTimelineProps } from "./types/view";

export function PeerTimeline({ comp, duration }: PeerTimelineProps) {
  const area = useRef<HTMLDivElement>(null);
  const peers = usePeers();
  const register = usePeerPointers(comp, (pointer) => {
    const element = area.current;
    if (pointer.area !== "timeline" || !element) return null;
    const row = pointer.layer === null ? null : element.closest(TIMELINE_AREA)?.querySelector(`[data-clip="${pointer.layer}"]`);
    if (pointer.layer !== null && !row) return null;
    const bounds = element.getBoundingClientRect();
    const target = row?.getBoundingClientRect();
    return [timelinePercent(pointer.time, duration) / 100 * bounds.width, target ? target.top - bounds.top + target.height / 2 : 0];
  });
  if (!peers.length) return null;
  return <div ref={area} className="layer-playhead-area peer-timeline" aria-hidden="true">
    {peers.map((person) => <PeerPlayhead key={`time:${person.id}`} person={person} comp={comp} duration={duration} />)}
    {peers.map((person) => <PeerPointer key={person.id} person={person} register={register} />)}
  </div>;
}
