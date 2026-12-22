import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PlaybackCanvas } from "../playback/PlaybackCanvas";
import { CanvasToolbar } from "./CanvasToolbar";
import { CompositionFrame } from "./CompositionFrame";
import { DragCanvas } from "./drag/DragCanvas";
import { CanvasToolMenu } from "./CanvasToolMenu";
import { CanvasSelection } from "./CanvasSelection";
import { CanvasOverlays } from "./CanvasOverlays";
import { CanvasTextEditor } from "./CanvasTextEditor";
import { CanvasTrackingPanel } from "./CanvasTrackingPanel";
import { GuideLines } from "./guides/GuideLines";
import { useViewerShortcuts } from "./hooks/use-viewer-shortcuts";
import { useCanvasTracking } from "./hooks/use-canvas-tracking";
import { useCanvasLayout } from "./hooks/use-canvas-layout";
import { useCanvasInteraction } from "./hooks/use-canvas-interaction";
import type { CompositionCanvasProps } from "./types/canvas";
import type { ViewerTool } from "./types/scene";
import "./viewer.css";

export function CompositionCanvas(props: CompositionCanvasProps) {
  const { comp, frame, layers, selectedLayers, busy, playback, cutTool } = props;
  const [tool, setTool] = useState<ViewerTool>("select");
  const [color, setColor] = useState("#7065ee");
  const [grid, setGrid] = useState(false);
  const [snapping, setSnapping] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const { viewportRef, layout, pan, setPan, changeZoom } = useCanvasLayout(comp.width, comp.height);
  const tracking = useCanvasTracking({ comp, layers, selected: selectedLayers, time: props.time, busy, execute: props.execute });
  const interaction = useCanvasInteraction({ ...props, tool, setTool, color, snapping, stageRef, viewportRef, layout, pan, setPan, onTrackPoint: tracking.choosePoint });
  useViewerShortcuts({ stageRef, busy, tool, setTool, cancel: interaction.cancel, onZoom: changeZoom, onGrid: () => setGrid((current) => !current) });
  const displayFrame = interaction.previewFrame ?? frame;
  const selected = layers.filter((layer) => selectedLayers.includes(layer.id));
  const hint = cutTool?.pendingCut ? "Schnitt wird gesetzt …"
    : cutTool?.cutMode ? "Clip in der Timeline anklicken, um ihn zu schneiden. Esc: beenden."
    : tool === "hand" ? "Ziehen, um die Ansicht zu verschieben. F: einpassen."
    : tool === "track" ? "Ein markantes Detail im Video anklicken. Die ausgewählte Ebene folgt ihm."
    : tool === "text" ? "Klicken, um Text zu setzen oder zu bearbeiten."
    : tool === "rect" || tool === "ellipse" ? "Form aufziehen. Shift: gleiche Seiten."
    : selected.some((layer) => !layer.editable) ? "Diese Ebene über die Eigenschaften bearbeiten."
    : "Ziehen: verschieben · Shift: einschränken · Esc: abbrechen";
  return <>
    <CanvasToolMenu tool={tool} onTool={(next) => { interaction.cancel(); tracking.cancel(); cutTool?.select(); setTool(next); }} onToolFocus={() => stageRef.current?.focus()} busy={busy} canTrack={tracking.canTrack}
      cutMode={cutTool?.cutMode} canCut={cutTool?.available} onCut={cutTool && (() => { interaction.cancel(); tracking.cancel(); setTool("select"); cutTool.activate(); })} />
    <CanvasToolbar color={color} onColor={setColor} scale={layout.scale} onZoom={changeZoom}
      grid={grid} onGrid={() => setGrid(!grid)} snapping={snapping} onSnapping={() => setSnapping(!snapping)}
      selectedLayers={selectedLayers} busy={busy} execute={props.execute} />
    <div ref={viewportRef} className="viewer canvas-viewport" data-tool={tool} data-dragging={Boolean(interaction.gesture)} aria-busy={busy}
      onPointerDown={(event) => interaction.begin(event)} onPointerMove={interaction.move} onPointerUp={(event) => { void interaction.end(event); }} onPointerCancel={interaction.cancel} onLostPointerCapture={interaction.lostCapture}>
      <div ref={stageRef} className="canvas-stage" role="region" aria-label="Komposition bearbeiten" aria-describedby={hintId} tabIndex={0}
        style={{ width: layout.width, height: layout.height, left: layout.left, top: layout.top }} onKeyDown={interaction.keyDown}
        onDoubleClick={() => interaction.openText()}>
        {displayFrame && <CompositionFrame frame={displayFrame} />}
        <DragCanvas {...interaction.dragSurface} />
        {!frame && !interaction.previewFrame && <div className="canvas-frame-status">{busy ? "Vorschau wird vorbereitet …" : "Keine Vorschau verfügbar"}</div>}
        {playback && <PlaybackCanvas {...playback} />}
        {grid && <div className="canvas-grid" aria-hidden="true" />}
        {comp.guides && <GuideLines guides={comp.guides} width={comp.width} height={comp.height} />}
        {!playback?.active && <CanvasSelection layers={interaction.displayLayers} selected={interaction.selected} width={comp.width} height={comp.height} scale={layout.scale} busy={busy || tool !== "select"} onTransform={interaction.begin} />}
        <CanvasOverlays gesture={interaction.gesture} tool={tool} color={color} width={comp.width} height={comp.height} guides={interaction.guides} trackPoint={tracking.pick?.point} />
      </div>
      {interaction.textEdit && <CanvasTextEditor key={`${interaction.textEdit.layer}:${interaction.textEdit.position.join()}`} edit={interaction.textEdit} busy={busy} onSave={interaction.saveText} onPreview={interaction.previewText} onCancel={interaction.cancel} />}
      {tracking.pick && <CanvasTrackingPanel pick={tracking.pick} sourceName={comp.layers.find((layer) => layer.id === tracking.pick?.source.id)?.name ?? "Video"} targetName={comp.layers.find((layer) => layer.id === tracking.pick?.target.id)?.name ?? "Zielebene"} time={props.time} end={tracking.end} busy={busy || tracking.pending} error={tracking.error} cancelling={tracking.cancelling} onTrack={async (size) => { const success = await tracking.track(size); if (success) setTool("select"); return success; }} onCancel={tracking.cancel} />}
      {interaction.previewError && <p className="canvas-preview-error" role="alert">Live-Vorschau: {interaction.previewError}</p>}
    </div>
    <div className="canvas-context">
      <span id={hintId}>{hint}</span>
      {selected.length === 1 && selected[0].isText && !selected[0].locked && <Button size="sm" variant="ghost" disabled={busy} onClick={interaction.openText}>Text bearbeiten</Button>}
      {cutTool?.error && <span className="canvas-context-error" role="alert">{cutTool.error}</span>}
    </div>
  </>;
}
