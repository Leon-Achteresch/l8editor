import { PeerPointer } from "./PeerPointer";
import { PeerSelection } from "./PeerSelection";
import { usePeerPointers } from "./hooks/use-peer-pointers";
import { usePeers } from "./hooks/use-peers";
import type { PeerViewerProps } from "./types/view";

export function PeerViewer({ comp, layers, width, height, scale }: PeerViewerProps) {
  const peers = usePeers();
  const register = usePeerPointers(comp, (pointer) => pointer.area === "viewer" ? [pointer.x * scale, pointer.y * scale] : null);
  if (!peers.length) return null;
  return <div className="peer-layer" aria-hidden="true">
    <PeerSelection layers={layers} width={width} height={height} />
    {peers.map((person) => <PeerPointer key={person.id} person={person} register={register} />)}
  </div>;
}
