import { Input } from "@/components/ui/input";
import { Fragment, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Blend, Diamond, Search } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { usePreviewTime } from "../playback/hooks/use-preview-time";
import { projectNameMatcher } from "../lib/project-name-search";
import { useTimelineViewState } from "./hooks/use-timeline-view-state";
import { useLayerSearchNavigation } from "./hooks/use-layer-search-navigation";
import { snapTimelineTime } from "./lib/timeline-scale";
import { TimelineLayerRow } from "./TimelineLayerRow";
import { TimelineLayerProperties } from "./TimelineLayerProperties";
import { SceneDetectionLauncher } from "./SceneDetectionLauncher";
import { TimelineRuler } from "./TimelineRuler";
import { TimelineZoom } from "./TimelineZoom";
import { LAYER_SWITCHES } from "./lib/layer-switches";
import { timelineLayerSelection } from "./lib/timeline-layer-selection";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import type { LayerTimelineProps } from "./types/row";

export function LayerTimeline({ comp, time: editorTime, selectedLayers, selectedKeys, busy, execute, clock, scrub, cutMode, pendingCut, onCut, propertyTree, revision = 0, propertyFilter = "", toolsSlot, active = true }: LayerTimelineProps) {
  const time = usePreviewTime(clock, editorTime);
  const [zoom, setZoom] = useTimelineViewState(comp?.id, "layerZoom", 1);
  const [draft, setDraft] = useState<number | null>(null);
  const [search, setSearch] = useTimelineViewState(comp?.id, "search", "");
  const { searchInput, results, resultsId, navigate, leaveResults, returnAfterSelection } = useLayerSearchNavigation();
  const [modes, setModes] = useTimelineViewState(comp?.id, "modes", false);
  const [hideShy, setHideShy] = useTimelineViewState(comp?.id, "hideShy", false);
  const [expanded, setExpanded] = useTimelineViewState(comp?.id, "expanded", {});
  const duration = Math.max(comp?.duration ?? 1, .001);
  const frameRate = comp?.frameRate ?? 30;
  const position = snapTimelineTime(draft ?? time, duration, frameRate);
  const layers = comp?.layers ?? [];
  const sceneLayer = selectedLayers.length === 1 ? layers.find((layer) => layer.id === selectedLayers[0]) : undefined;
  const canDetectScenes = Boolean(comp && sceneLayer && !sceneLayer.audioOnly && ["Footage", "Composition"].includes(sceneLayer.type));
  const stackIndices = useMemo(() => new Map(layers.map((layer, index) => [layer.id, index])), [layers]);
  const visible = useMemo(() => {
    const matches = projectNameMatcher(search);
    if (!matches && !hideShy) return layers;
    return layers.filter(layer => !(hideShy && layer.switches?.shy) && (!matches || matches(layer.name)));
  }, [layers, search, hideShy]);
  // Scrubbing changes the ruler at pointer frequency; the unchanged layer stack
  // (including its many switches and menus) does not need to render each time.
  const rows = useMemo(() => visible.map((layer) => {
    const key = `${propertyFilter}:${layer.id}`;
    const open = expanded[key] ?? Boolean(propertyFilter && selectedLayers.includes(layer.id));
    return <Fragment key={layer.id}>
      <TimelineLayerRow cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} index={stackIndices.get(layer.id) ?? 0} parentIndex={layer.parent == null ? undefined : stackIndices.get(layer.parent)} layers={layers} selectedLayers={selectedLayers} expanded={open} modes={modes} duration={duration} frameRate={frameRate} busy={busy} execute={execute}
        onSelect={event => { void execute("layer.select", { layers: timelineLayerSelection(visible, layer.id, selectedLayers, event) }); }}
        onExpand={() => setExpanded((current) => ({ ...current, [key]: !open }))} />
      {comp && open && <TimelineLayerProperties active={active} selectedKeys={selectedKeys} layer={layer} comp={comp.id} time={editorTime} duration={duration} frameRate={frameRate} busy={busy} execute={execute} revision={revision} tree={layer.id === selectedLayers[0] ? propertyTree : undefined} filter={selectedLayers.includes(layer.id) ? propertyFilter : ""} />}
    </Fragment>;
  }), [visible, stackIndices, propertyFilter, expanded, selectedLayers, selectedKeys, layers, modes, duration, frameRate, busy, execute, cutMode, pendingCut, onCut, comp, editorTime, revision, propertyTree, active]);
  const tools = <div className="layer-timeline-tools" hidden={!active} inert={!active}>
    <label className="layer-search"><Search size={12} aria-hidden="true" /><Input ref={searchInput} type="search" aria-label="Ebenen suchen" aria-controls={resultsId} aria-keyshortcuts="ArrowDown ArrowUp"
      title="Mit den Pfeiltasten Treffer durchgehen, mit Eingabe auswählen. Escape führt zurück zur Suche." placeholder="Ebenen suchen" value={search} onKeyDown={navigate} onChange={(event) => setSearch(event.target.value)} /></label>
    <IconButton icon={<EffectcraftIcon kind="shy" size={14} />} title="Schüchterne Ebenen ausblenden" tooltip="Ebenen mit aktiviertem Schüchtern-Schalter ausblenden" aria-pressed={hideShy} onClick={() => setHideShy(!hideShy)} />
    <IconButton icon={<Blend size={14} />} title="Schalter / Modi" tooltip="Zwischen Ebenenschaltern und Füllmethoden wechseln" aria-pressed={modes} onClick={() => setModes(!modes)} />
  </div>;
  return <section className="layer-timeline" data-cut-mode={cutMode} aria-label="Timeline">
    {toolsSlot === undefined ? <div className="studio-panel-bar" data-edge="top">{tools}</div> : toolsSlot && createPortal(tools, toolsSlot)}
    <div className="layer-timeline-scroll">
      <div className="layer-timeline-content" style={{ width: `calc(var(--layer-header-width) + (100% - var(--layer-header-width)) * ${zoom})` }}>
        <div className="layer-timeline-top">
          <div className="layer-column-labels"><div className="layer-feature-headings" aria-hidden="true"><EffectcraftIcon kind="eye" size={11} /><EffectcraftIcon kind="speaker" size={11} /><EffectcraftIcon kind="solo" size={11} /><EffectcraftIcon kind="lock" size={11} /></div><Diamond size={9} aria-hidden="true" /><span>#</span><span /><span>Ebenenname</span>
            {modes ? <span className="layer-mode-heading">Füllmethode</span> : <div className="layer-switch-headings" aria-hidden="true">{LAYER_SWITCHES.map((spec) => <EffectcraftIcon key={spec.command} kind={spec.icon} size={11} />)}</div>}
            <span className="layer-parent-heading"><EffectcraftIcon kind="pickWhip" size={11} />Übergeordnet</span></div>
          <div className="layer-time-navigation">
            <TimelineRuler duration={duration} frameRate={frameRate} position={position} busy={busy} active={Boolean(comp)} execute={execute} onDraft={setDraft} scrub={scrub} />
            <div className="layer-work-area" aria-label="Arbeitsbereich"><span style={{ left: `${(comp?.workArea?.[0] ?? 0) / duration * 100}%`, width: `${((comp?.workArea?.[1] ?? duration) - (comp?.workArea?.[0] ?? 0)) / duration * 100}%` }} /></div>
          </div>
        </div>
        <div ref={results} id={resultsId} className="layer-timeline-body" onKeyDown={navigate} onBlur={leaveResults} onPointerDown={leaveResults} onClick={returnAfterSelection}>
          {rows}
          {visible.length === 0 && <div className="layer-timeline-empty">{search.trim() ? "Keine passenden Ebenen." : hideShy && layers.length ? "Schüchterne Ebenen sind ausgeblendet." : comp ? "Noch keine Ebenen." : "Keine Komposition geöffnet."}</div>}
        </div>
        <div className="layer-playhead-area" aria-hidden="true"><i style={{ left: `${position / duration * 100}%` }} /></div>
      </div>
    </div>
    <footer className="studio-panel-bar layer-timeline-footer">
      <span className="studio-meta" aria-live="polite" aria-atomic="true">
        {visible.length < layers.length && `${visible.length} von `}{layers.length} {layers.length === 1 ? "Ebene" : "Ebenen"}
      </span><span className="studio-panel-bar-spacer" />
      {canDetectScenes && comp && sceneLayer && <SceneDetectionLauncher comp={comp} layer={sceneLayer} busy={busy} execute={execute} />}
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => { void execute("comp.workArea", { set: "begin" }); }}>Anfang setzen</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => { void execute("comp.workArea", { set: "end" }); }}>Ende setzen</Button>
      <TimelineZoom zoom={zoom} onZoom={setZoom} />
    </footer>
  </section>;
}
