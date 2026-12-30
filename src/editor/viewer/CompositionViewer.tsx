import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { Aperture, Plus } from "lucide-react";
import { Illustration } from "@/components/illustration/Illustration";
import { Button } from "@/components/ui/button";
import type { CompositionViewerProps } from "./types/composition-viewer";
import { CompositionCanvas } from "./CompositionCanvas";
import { CompositionFrame } from "./CompositionFrame";
import { ViewerHeading } from "./ViewerHeading";

export function CompositionViewer({ comp, pin, frame, busy, onCreate, onDemo, layers = [], selectedLayers = [], time = 0, execute, playback, cutTool, layerTree, generation = 0, revision = 0, title }: CompositionViewerProps) {
  const pinnedAway = Boolean(pin && pin.comp !== comp?.id);
  return <>
    <ViewerHeading comp={comp} pin={pin} busy={busy} generation={generation} revision={revision} title={title} execute={execute} />
    {comp && execute && !pinnedAway ? <CompositionCanvas key={comp.id} comp={comp} frame={frame} busy={busy} layers={layers} selectedLayers={selectedLayers} time={time} execute={execute} playback={playback} cutTool={cutTool} layerTree={layerTree} /> : <div className="viewer" aria-busy={busy} role={pinnedAway ? "group" : undefined} aria-label={pinnedAway ? "Angeheftete Vorschau" : undefined}>
      {frame ? <CompositionFrame frame={frame} /> : comp || pin ? <div className="empty-view"><Aperture size={28} strokeWidth={1.25} aria-hidden="true" /><strong>{busy ? "Vorschau wird vorbereitet …" : "Keine Vorschau verfügbar"}</strong><p>{busy ? "Einen Moment bitte." : "Ändere eine Eigenschaft oder navigiere zu einem anderen Frame."}</p></div> : <div className="empty-view">
        <Illustration name="compositions" size={132} /><h1>Hier beginnt deine nächste Idee.</h1>
        <div className="empty-view-actions"><Button {...guideAnchor("preview.comp")} variant="default" disabled={busy} onClick={onCreate}><Plus size={14} aria-hidden="true" />Neue Komposition</Button><Button variant="ghost" disabled={busy} onClick={onDemo}>Demo entdecken</Button></div>
      </div>}
    </div>}
  </>;
}
