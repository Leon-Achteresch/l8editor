import { Aperture, Film, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CompositionViewerProps } from "./types/composition-viewer";
import { CompositionCanvas } from "./viewer/CompositionCanvas";
import { CompositionFrame } from "./viewer/CompositionFrame";

export function CompositionViewer({ comp, frame, busy, onCreate, onDemo, layers = [], selectedLayers = [], time = 0, execute, playback, cutTool }: CompositionViewerProps) {
  return <>
    <div className="composition-heading"><h2>{comp ? comp.name : "Komposition"}</h2><span>{comp ? `${comp.width} × ${comp.height} · ${Number(comp.frameRate.toFixed(2))} fps` : "Vorschau"}</span></div>
    {comp && execute ? <CompositionCanvas key={comp.id} comp={comp} frame={frame} busy={busy} layers={layers} selectedLayers={selectedLayers} time={time} execute={execute} playback={playback} cutTool={cutTool} /> : <div className="viewer" aria-busy={busy}>
      {frame ? <CompositionFrame frame={frame} /> : comp ? <div className="empty-view"><Aperture size={28} strokeWidth={1.25} aria-hidden="true" /><strong>{busy ? "Vorschau wird vorbereitet …" : "Keine Vorschau verfügbar"}</strong><p>{busy ? "Einen Moment bitte." : "Ändere eine Eigenschaft oder navigiere zu einem anderen Frame."}</p></div> : <div className="empty-view">
        <span className="empty-view-symbol"><Film size={24} strokeWidth={1.25} aria-hidden="true" /></span><span className="studio-eyebrow">DEIN ARBEITSPLATZ FÜR BEWEGUNG</span><h1>Hier beginnt deine nächste Idee.</h1><p>Starte mit einer Komposition oder entdecke das Demo-Projekt.</p>
        <div className="empty-view-actions"><Button variant="default" disabled={busy} onClick={onCreate}><Plus size={14} aria-hidden="true" />Neue Komposition</Button><Button variant="ghost" disabled={busy} onClick={onDemo}>Demo entdecken</Button></div>
      </div>}
    </div>}
  </>;
}
