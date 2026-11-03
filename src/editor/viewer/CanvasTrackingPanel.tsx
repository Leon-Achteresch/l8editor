import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CanvasTrackingPanelProps } from "./types/tracking";

export function CanvasTrackingPanel({ sourceName, targetName, time, end, busy, error, cancelling = false, onTrack, onCancel }: CanvasTrackingPanelProps) {
  const [size, setSize] = useState(32);
  return <form className="canvas-text-editor canvas-tracking-panel" aria-label="Bewegung verfolgen" onPointerDown={(event) => event.stopPropagation()}
    onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !cancelling) { event.preventDefault(); onCancel(); } }}
    onSubmit={(event) => { event.preventDefault(); void onTrack(size); }}>
    <strong>{sourceName}<span aria-hidden="true"> → </span>{targetName}</strong>
    <p>Das markierte Detail wird ab {time.toFixed(2)} s verfolgt. Die Zielebene behält ihren Abstand.</p>
    <label>Suchdetail (px)<Input data-studio-control="field" aria-label="Größe des Tracking-Details" type="number" min={8} max={256} step={1} value={Number.isNaN(size) ? "" : size} disabled={busy} onChange={(event) => setSize(event.target.valueAsNumber)} /></label>
    {error && <p role="alert">{error}</p>}
    <div><span role="status">{cancelling ? "Wird abgebrochen …" : busy ? "Bewegung wird analysiert …" : `Bis ${end.toFixed(2)} s`}</span><Button size="sm" variant="ghost" disabled={cancelling} aria-busy={cancelling} onClick={onCancel}>Abbrechen</Button><Button type="submit" size="sm" variant="default" disabled={busy || time >= end || !Number.isFinite(size) || size < 8 || size > 256}>Bewegung übernehmen</Button></div>
  </form>;
}
