import { Aperture, Plus } from "lucide-react";
import { MotionButton } from "@/components/interaction/MotionButton";
import type { CompositionViewerProps } from "./types/composition-viewer";
import { CompositionCanvas } from "./viewer/CompositionCanvas";

export function CompositionViewer({ comp, frame, busy, onCreate, onDemo, layers = [], selectedLayers = [], time = 0, execute, playback }: CompositionViewerProps) {
  return <>
    <div className="composition-heading"><h2>{comp?.name || "Komposition"}</h2><span>{comp ? `${comp.width} × ${comp.height} · ${Number(comp.frameRate.toFixed(2))} fps` : "Vorschau"}</span></div>
    {comp && execute ? <CompositionCanvas key={comp.id} comp={comp} frame={frame} busy={busy} layers={layers} selectedLayers={selectedLayers} time={time} execute={execute} playback={playback} /> : <div className="viewer" aria-busy={busy}>
      {frame ? <img src={frame} alt="Von L8 Engine gerenderte Komposition" /> : comp ? <div className="empty-view"><Aperture size={28} strokeWidth={1.25} aria-hidden="true" /><strong>{busy ? "Vorschau wird vorbereitet …" : "Keine Vorschau verfügbar"}</strong><p>{busy ? "Einen Moment bitte." : "Ändere eine Eigenschaft oder navigiere zu einem anderen Frame."}</p></div> : <div className="empty-view">
        <div className="empty-view-symbol"><Aperture size={30} strokeWidth={1.25} aria-hidden="true" /></div>
        <span className="studio-eyebrow">DEIN ARBEITSBEREICH</span><h1>Alles beginnt<br />mit einem Frame.</h1><p>Raum für deine nächste Idee.</p>
        <div className="empty-view-actions"><MotionButton variant="primary" disabled={busy} onClick={onCreate}><Plus size={14} aria-hidden="true" />Neue Komposition</MotionButton><MotionButton variant="ghost" disabled={busy} onClick={onDemo}>Demo entdecken</MotionButton></div>
      </div>}
    </div>}
  </>;
}
