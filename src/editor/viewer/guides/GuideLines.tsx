import type { GuideLinesProps } from "./types/guide-profiles";

export function GuideLines({ guides, width, height }: GuideLinesProps) {
  return <svg className="canvas-overlays canvas-profile-guides" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    {guides.map((guide, index) => {
      const extent = guide.vertical ? width : height;
      const position = guide.percent ? guide.position / 100 * extent : guide.position;
      if (!Number.isFinite(position) || position < 0 || position > extent) return null;
      // Guide indices are their native identity; there are no stable IDs in the guide contract.
      return guide.vertical ? <line key={index} x1={position} x2={position} y1={0} y2={height} />
        : <line key={index} x1={0} x2={width} y1={position} y2={position} />;
    })}
  </svg>;
}
