import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Input } from "@/components/ui/input";
import { useCallback, useMemo, useState } from "react";
import { Blend, Diamond, Search } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { projectNameMatcher } from "../lib/project-name-search";
import { useTimelineWheel } from "./hooks/use-timeline-wheel";
import { useTimelineViewState } from "./hooks/use-timeline-view-state";
import { useLayerSearchNavigation } from "./hooks/use-layer-search-navigation";
import { EmptyTimelineStart } from "./EmptyTimelineStart";
import { LayerTimelineRows } from "./LayerTimelineRows";
import { SceneDetectionLauncher } from "./SceneDetectionLauncher";
import { TimelineNavigation } from "./TimelineNavigation";
import { PeerTimeline } from "@/features/collab/lib/session-parts";
import { WhileCollaborating } from "@/features/collab/WhileCollaborating";
import { TimelinePlayhead } from "./TimelinePlayhead";
import { TimelineTools } from "./TimelineTools";
import { TimelineZoom } from "./TimelineZoom";
import { LAYER_SWITCHES } from "./lib/layer-switches";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import type { LayerTimelineProps, TimelineLayer } from "./types/row";

const NO_LAYERS: TimelineLayer[] = [];

export function LayerTimeline({ comp, time: editorTime, selectedLayers, selectedKeys, busy, execute, clock, cache, scrub, cutMode, pendingCut, onCut, propertyTree, revision = 0, propertyFilter = "", toolsSlot, onTemplates, active = true }: LayerTimelineProps) {
  const [zoom, setZoom] = useTimelineViewState(comp?.id, "layerZoom", 1);
  const scroller = useTimelineWheel({ zoom, onZoom: setZoom });
  const [draft, setDraft] = useState<number | null>(null);
  const [search, setSearch] = useTimelineViewState(comp?.id, "search", "");
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const attachScroller = useCallback((area: HTMLDivElement | null) => { scroller.current = area; setViewport(area); }, [scroller]);
  const [modes, setModes] = useTimelineViewState(comp?.id, "modes", false);
  const [hideShy, setHideShy] = useTimelineViewState(comp?.id, "hideShy", false);
  const [expanded, setExpanded] = useTimelineViewState(comp?.id, "expanded", {});
  const duration = Math.max(comp?.duration ?? 1, .001);
  const frameRate = comp?.frameRate ?? 30;
  const layers = comp?.layers ?? NO_LAYERS;
  const sceneLayer = selectedLayers.length === 1 ? layers.find((layer) => layer.id === selectedLayers[0]) : undefined;
  const canDetectScenes = Boolean(comp && sceneLayer && !sceneLayer.audioOnly && ["Footage", "Composition"].includes(sceneLayer.type));
  const visible = useMemo(() => {
    const matches = projectNameMatcher(search);
    if (!matches && !hideShy) return layers;
    return layers.filter(layer => !(hideShy && layer.switches?.shy) && (!matches || matches(layer.name)));
  }, [layers, search, hideShy]);
  const { searchInput, results, focusRow, resultsId, navigate, leaveResults, returnAfterSelection } = useLayerSearchNavigation(visible.length);
  const untouched = Boolean(comp && !layers.length && !search.trim());
  const emptyMessage = search.trim() ? "Keine passenden Ebenen." : hideShy && layers.length ? "Schüchterne Ebenen sind ausgeblendet." : comp ? "" : "Keine Komposition geöffnet.";
  // Scrubbing changes the ruler at pointer frequency; the unchanged layer stack
  // (including its many switches and menus) does not need to render each time.
  const rows = useMemo(() => <LayerTimelineRows id={resultsId} comp={comp} time={editorTime} visible={visible} layers={layers} selectedLayers={selectedLayers} selectedKeys={selectedKeys} modes={modes}
    duration={duration} frameRate={frameRate} busy={busy} execute={execute} revision={revision} propertyTree={propertyTree} propertyFilter={propertyFilter} expanded={expanded} setExpanded={setExpanded}
    cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} active={active} emptyMessage={emptyMessage} viewport={viewport} body={results} focusRow={focusRow} onKeyDown={navigate} onLeave={leaveResults} onClick={returnAfterSelection} />,
  [resultsId, comp, editorTime, visible, layers, selectedLayers, selectedKeys, modes, duration, frameRate, busy, execute, revision, propertyTree, propertyFilter, expanded, setExpanded, cutMode, pendingCut, onCut, active, emptyMessage, viewport, results, focusRow, navigate, leaveResults, returnAfterSelection]);
  return <section className="layer-timeline" data-cut-mode={cutMode} aria-label="Timeline">
    <TimelineTools slot={toolsSlot} active={active}>
      <label className="layer-search"><Search size={12} aria-hidden="true" /><Input ref={searchInput} type="search" aria-label="Ebenen suchen" aria-controls={resultsId} aria-keyshortcuts="ArrowDown ArrowUp"
        title="Mit den Pfeiltasten Treffer durchgehen, mit Eingabe auswählen. Escape führt zurück zur Suche." placeholder="Ebenen suchen" value={search} onKeyDown={navigate} onChange={(event) => setSearch(event.target.value)} /></label>
      <IconButton icon={<EffectcraftIcon kind="shy" size={14} />} term="shy" title="Schüchterne Ebenen ausblenden" tooltip="Ebenen mit aktiviertem Schüchtern-Schalter ausblenden" aria-pressed={hideShy} onClick={() => setHideShy(!hideShy)} />
      <IconButton icon={<Blend size={14} />} term="blendMode" title="Schalter / Füllmethode" tooltip="Zwischen Ebenenschaltern und Füllmethoden wechseln" aria-pressed={modes} onClick={() => setModes(!modes)} />
    </TimelineTools>
    <div ref={attachScroller} className="layer-timeline-scroll">
      <div className="layer-timeline-content" style={{ width: `calc(var(--layer-header-width) + (100% - var(--layer-header-width)) * ${zoom})` }}>
        <div className="layer-timeline-top">
          <div className="layer-column-labels"><div className="layer-feature-headings" aria-hidden="true"><EffectcraftIcon kind="eye" size={11} /><EffectcraftIcon kind="speaker" size={11} /><EffectcraftIcon kind="solo" size={11} /><EffectcraftIcon kind="lock" size={11} /></div><Diamond size={9} aria-hidden="true" /><span>#</span><span /><span>Ebenenname</span>
            {modes ? <span className="layer-mode-heading"><GlossaryTerm>Füllmethode</GlossaryTerm></span> : <div className="layer-switch-headings" aria-hidden="true">{LAYER_SWITCHES.map((spec) => <EffectcraftIcon key={spec.command} kind={spec.icon} size={11} />)}</div>}
            <span className="layer-parent-heading"><EffectcraftIcon kind="pickWhip" size={11} /><GlossaryTerm>Übergeordnet</GlossaryTerm></span></div>
          <TimelineNavigation duration={duration} frameRate={frameRate} clock={clock} time={editorTime} draft={draft} busy={busy} active={Boolean(comp)} workArea={comp?.workArea} markers={comp?.markers} comp={comp?.id} execute={execute} onDraft={setDraft} scrub={scrub} cache={cache} />
        </div>
        {rows}
        {untouched && <EmptyTimelineStart busy={busy} execute={execute} onTemplates={onTemplates} />}
        <TimelinePlayhead clock={clock} time={editorTime} draft={draft} duration={duration} frameRate={frameRate} />
        {comp && <WhileCollaborating><PeerTimeline comp={comp.id} duration={duration} /></WhileCollaborating>}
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
