import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useContext, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { EditorActivityContext } from "../lib/editor-activity-context";
import { useBusyAttribute } from "../hooks/use-busy-attribute";
import { PlaybackCanvas } from "../playback/PlaybackCanvas";
import { CanvasToolbar } from "./CanvasToolbar";
import { CanvasFrame } from "./CanvasFrame";
import { CanvasGestureLayer } from "./CanvasGestureLayer";
import { CanvasStage } from "./CanvasStage";
import { DragCanvas } from "./drag/DragCanvas";
import { CanvasToolMenu } from "./CanvasToolMenu";
import { CanvasTextEditor } from "./CanvasTextEditor";
import { CanvasTrackingPanel } from "./CanvasTrackingPanel";
import { useMaskTool } from "./mask/hooks/use-mask-tool";
import { LazyMaskEditor } from "./mask/LazyMaskEditor";
import { GuideLines } from "./guides/GuideLines";
import { PeerViewer } from "@/features/collab/lib/session-parts";
import { WhileCollaborating } from "@/features/collab/WhileCollaborating";
import { useViewerShortcuts } from "./hooks/use-viewer-shortcuts";
import { useCanvasTracking } from "./hooks/use-canvas-tracking";
import { useCanvasLayout } from "./hooks/use-canvas-layout";
import { useCanvasInteraction } from "./hooks/use-canvas-interaction";
import type { CompositionCanvasProps } from "./types/canvas";
import type { ViewerTool } from "./types/scene";
import "./viewer.css";

export function CompositionCanvas(props: CompositionCanvasProps) {
  const { comp, frame, layers, selectedLayers, busy, playback, cutTool } = props;
  const [pickedTool, setPickedTool] = useState<ViewerTool>("select");
  const maskTool = useMaskTool(props);
  const tool = maskTool ? "select" : pickedTool;
  const setTool = (next: ViewerTool) => { setPickedTool(next); if (next !== "select") maskTool?.close(); };
  const [color, setColor] = useState("#7065ee");
  const [grid, setGrid] = useState(false);
  const [snapping, setSnapping] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const { viewportRef, layout, pan, changeZoom } = useCanvasLayout(comp.width, comp.height);
  const tracking = useCanvasTracking({ comp, layers, selected: selectedLayers, time: props.time, busy, execute: props.execute });
  const interaction = useCanvasInteraction({ ...props, tool, setTool, color, snapping, stageRef, viewportRef, layout, pan, onTrackPoint: tracking.choosePoint });
  useViewerShortcuts({ stageRef, busy, tool, setTool, cancel: interaction.cancel, onZoom: changeZoom, onGrid: () => setGrid((current) => !current) });
  const { view } = interaction;
  useBusyAttribute(viewportRef, useContext(EditorActivityContext), busy);
  const panning = useSyncExternalStore(view.subscribe, () => view.get()?.gesture.mode === "pan");
  const selected = layers.filter((layer) => selectedLayers.includes(layer.id));
  const hint = maskTool ? "Punkte und Griffe ziehen · Linie anklicken: neuer Punkt · Doppelklick: rund oder eckig · Entf: löschen · Esc: fertig"
    : cutTool?.pendingCut ? "Schnitt wird gesetzt …"
    : cutTool?.cutMode ? "Clip in der Timeline anklicken, um ihn zu schneiden. Esc: beenden."
    : tool === "hand" ? "Ziehen, um die Ansicht zu verschieben. F: einpassen."
    : tool === "camera" ? "Ziehen: Kamera drehen · Umschalt: verschieben · Alt: vor und zurück · Pfeiltasten: 5°"
    : tool === "track" ? "Ein markantes Detail im Video anklicken. Die ausgewählte Ebene folgt ihm."
    : tool === "text" ? "Klicken, um Text zu setzen oder zu bearbeiten."
    : tool === "rect" || tool === "ellipse" ? "Form aufziehen. Umschalt: gleiche Seiten."
    : selected.some((layer) => !layer.editable) ? "Diese Ebene über die Eigenschaften bearbeiten."
    : "Ziehen: verschieben · Ecke ziehen: Größe, mit Umschalt frei · Esc: abbrechen";
  return <>
    <CanvasToolMenu tool={tool} onTool={(next) => { interaction.cancel(); tracking.cancel(); cutTool?.select(); setTool(next); }} onToolFocus={() => stageRef.current?.focus()} busy={busy} canTrack={tracking.canTrack} canMoveCamera={layers.some((layer) => layer.space)}
      cutMode={cutTool?.cutMode} canCut={cutTool?.available} onCut={cutTool && (() => { interaction.cancel(); tracking.cancel(); setTool("select"); cutTool.activate(); })} />
    <CanvasToolbar color={color} onColor={setColor} scale={layout.scale} onZoom={changeZoom}
      grid={grid} onGrid={() => setGrid(!grid)} snapping={snapping} onSnapping={() => setSnapping(!snapping)}
      selectedLayers={selectedLayers} busy={busy} execute={props.execute} />
    <div ref={viewportRef} {...guideAnchor("preview.canvas")} className="viewer canvas-viewport" data-tool={tool} data-dragging={panning}
      onPointerDown={(event) => interaction.begin(event)} onPointerMove={interaction.move} onPointerUp={(event) => { void interaction.end(event); }} onPointerCancel={interaction.drop} onDoubleClick={interaction.openTextAt}
      onLostPointerCapture={(event) => { if (event.target === event.currentTarget) interaction.drop(event); }}>
      <CanvasStage delegate={maskTool ? ".mask-editor" : undefined} stageRef={stageRef} layout={layout} pan={pan} hintId={hintId} onKeyDown={interaction.keyDown}>
        <CanvasFrame frame={frame} preview={interaction.previewFrame} busy={busy} />
        <DragCanvas {...interaction.dragSurface} />
        {playback && <PlaybackCanvas {...playback} />}
        {grid && <div className="canvas-grid" aria-hidden="true" />}
        {comp.guides && <GuideLines guides={comp.guides} width={comp.width} height={comp.height} />}
        <CanvasGestureLayer view={view} layers={layers} selectedLayers={selectedLayers} playing={Boolean(playback?.active)} busy={busy || Boolean(maskTool)} tool={tool} color={color}
          width={comp.width} height={comp.height} scale={layout.scale} trackPoint={tracking.pick?.point} onTransform={interaction.begin} />
        {maskTool && <LazyMaskEditor key={maskTool.layer.id} comp={comp.id} layer={maskTool.layer} masks={maskTool.masks} width={comp.width} height={comp.height} scale={layout.scale} time={props.time} busy={busy}
          onPreview={interaction.previewBatch} onCommit={interaction.commitLive} onCancel={interaction.cancel} onClose={() => { maskTool.close(); stageRef.current?.focus(); }} />}
        <WhileCollaborating><PeerViewer comp={comp.id} layers={layers} width={comp.width} height={comp.height} scale={layout.scale} /></WhileCollaborating>
      </CanvasStage>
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
