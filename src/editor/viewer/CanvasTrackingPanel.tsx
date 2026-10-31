import { useState } from "react";
import { MotionButton } from "@/components/interaction/MotionButton";
import { MotionInput } from "@/components/interaction/MotionInput";
import type { CanvasTrackingPanelProps } from "./types/tracking";

export function CanvasTrackingPanel({ sourceName, targetName, time, end, busy, onTrack, onCancel }: CanvasTrackingPanelProps) {
  const [size, setSize] = useState(32);
  return <form className="canvas-text-editor canvas-tracking-panel" aria-label="Bewegung verfolgen" onPointerDown={(event) => event.stopPropagation()}
    onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape" && !busy) onCancel(); }}
    onSubmit={(event) => { event.preventDefault(); void onTrack(size); }}>
    <strong>{sourceName}<span aria-hidden="true"> → </span>{targetName}</strong>
    <p>Das markierte Detail wird ab {time.toFixed(2)} s verfolgt. Die Zielebene behält ihren Abstand.</p>
    <label>Suchdetail (px)<MotionInput aria-label="Größe des Tracking-Details" type="number" min={8} max={256} step={1} value={size} disabled={busy} onChange={(event) => setSize(event.target.valueAsNumber)} /></label>
    <div><span role="status">{busy ? "Bewegung wird analysiert …" : `Bis ${end.toFixed(2)} s`}</span><MotionButton size="small" variant="ghost" disabled={busy} onClick={onCancel}>Abbrechen</MotionButton><MotionButton type="submit" size="small" variant="primary" disabled={busy || time >= end || !Number.isFinite(size) || size < 8 || size > 256}>Bewegung übernehmen</MotionButton></div>
  </form>;
}
