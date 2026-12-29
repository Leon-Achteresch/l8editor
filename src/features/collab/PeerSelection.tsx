import { useCollabStore } from "./lib/collab-store";
import type { PeerSelectionProps } from "./types/view";

export function PeerSelection({ layers, width, height }: PeerSelectionProps) {
  const marks = useCollabStore((state) => state.marks);
  return <svg className="peer-selection" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
    {layers.filter((layer) => marks[layer.id] !== undefined).map((layer) =>
      <polygon key={layer.id} data-peer={marks[layer.id]} points={layer.quad.map((point) => point.join()).join(" ")} />)}
  </svg>;
}
