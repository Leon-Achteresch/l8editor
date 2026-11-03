import { Fragment, useMemo, useState } from "react";
import { Blend, Diamond, Search, ZoomIn, ZoomOut } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { usePreviewTime } from "../playback/hooks/use-preview-time";
import { useTimelineViewState } from "./hooks/use-timeline-view-state";
import { snapTimelineTime } from "./lib/timeline-scale";
import { timelineTimecode } from "../lib/timeline-timecode";
import { TimelineLayerRow } from "./TimelineLayerRow";
import { TimelineLayerProperties } from "./TimelineLayerProperties";
import { TimelineRuler } from "./TimelineRuler";
import { LAYER_SWITCHES } from "./lib/layer-switches";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import type { LayerTimelineProps } from "./types/row";

export function LayerTimeline({ comp, time: editorTime, selectedLayers, selectedKeys, busy, execute, clock, scrub, cutMode, pendingCut, onCut, propertyTree, revision = 0, propertyFilter = "" }: LayerTimelineProps) {
  const time = usePreviewTime(clock, editorTime);
  const [zoom, setZoom] = useTimelineViewState(comp?.id, "layerZoom", 1);
  const [draft, setDraft] = useState<number | null>(null);
  const [search, setSearch] = useTimelineViewState(comp?.id, "search", "");
  const [modes, setModes] = useTimelineViewState(comp?.id, "modes", false);
  const [hideShy, setHideShy] = useTimelineViewState(comp?.id, "hideShy", false);
  const [expanded, setExpanded] = useTimelineViewState(comp?.id, "expanded", {});
  const duration = Math.max(comp?.duration ?? 1, .001);
  const frameRate = comp?.frameRate ?? 30;
  const position = snapTimelineTime(draft ?? time, duration, frameRate);
  const layers = comp?.layers ?? [];
  const visible = useMemo(() => layers.filter((layer) => layer.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && !(hideShy && layer.switches?.shy)), [layers, search, hideShy]);
  // Scrubbing changes the ruler at pointer frequency; the unchanged layer stack
  // (including its many switches and menus) does not need to render each time.
  const rows = useMemo(() => visible.map((layer) => {
    const key = `${propertyFilter}:${layer.id}`;
    const open = expanded[key] ?? Boolean(propertyFilter && selectedLayers.includes(layer.id));
    return <Fragment key={layer.id}>
      <TimelineLayerRow cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} index={layers.indexOf(layer)} layers={layers} selectedLayers={selectedLayers} expanded={open} modes={modes} duration={duration} frameRate={frameRate} busy={busy} execute={execute}
        onExpand={() => setExpanded((current) => ({ ...current, [key]: !open }))} />
      {comp && open && <TimelineLayerProperties selectedKeys={selectedKeys} layer={layer} comp={comp.id} time={time} duration={duration} frameRate={frameRate} busy={busy} execute={execute} revision={revision} tree={layer.id === selectedLayers[0] ? propertyTree : undefined} filter={selectedLayers.includes(layer.id) ? propertyFilter : ""} />}
    </Fragment>;
  }), [visible, propertyFilter, expanded, selectedLayers, selectedKeys, layers, modes, duration, frameRate, busy, execute, cutMode, pendingCut, onCut, comp, time, revision, propertyTree]);
  return <section className="layer-timeline" data-cut-mode={cutMode} aria-label="Timeline">
    <div className="layer-timeline-scroll">
      <div className="layer-timeline-content" style={{ width: `calc(var(--layer-header-width) + (100% - var(--layer-header-width)) * ${zoom})` }}>
        <div className="layer-timeline-top">
          <div className="layer-timeline-tools">
            <div className="layer-time-display"><output aria-label="Timeline-Zeit">{timelineTimecode(position, frameRate)}</output><span>{String(Math.floor(position * frameRate)).padStart(5, "0")} ({Number(frameRate.toFixed(2))} fps)</span></div>
            <label className="layer-search"><Search size={12} aria-hidden="true" /><input type="search" aria-label="Ebenen suchen" placeholder="Suchen" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <div className="layer-timeline-options"><IconButton icon={<EffectcraftIcon kind="shy" size={14} />} title="Schüchterne Ebenen ausblenden" tooltip="Ebenen mit aktiviertem Schüchtern-Schalter ausblenden" aria-pressed={hideShy} onClick={() => setHideShy(!hideShy)} />
              <IconButton icon={<Blend size={14} />} title="Schalter / Modi" tooltip="Zwischen Ebenenschaltern und Füllmethoden wechseln" aria-pressed={modes} onClick={() => setModes(!modes)} /></div>
          </div>
          <div className="layer-time-navigation"><div className="layer-time-navigator" aria-hidden="true"><span /></div>
            <TimelineRuler duration={duration} frameRate={frameRate} position={position} busy={busy} active={Boolean(comp)} execute={execute} onDraft={setDraft} scrub={scrub} />
          </div>
        </div>
        <div className="layer-timeline-columns">
          <div className="layer-column-labels"><div className="layer-feature-headings" aria-hidden="true"><EffectcraftIcon kind="eye" size={11} /><EffectcraftIcon kind="speaker" size={11} /><EffectcraftIcon kind="solo" size={11} /><EffectcraftIcon kind="lock" size={11} /></div><Diamond size={9} aria-hidden="true" /><span>#</span><span /><span>Ebenenname</span>
            {modes ? <span className="layer-mode-heading">Füllmethode</span> : <div className="layer-switch-headings" aria-hidden="true">{LAYER_SWITCHES.map((spec) => <EffectcraftIcon key={spec.command} kind={spec.icon} size={11} />)}</div>}
            <span className="layer-parent-heading"><EffectcraftIcon kind="pickWhip" size={11} />Übergeordnet</span></div>
          <div className="layer-work-area" aria-label="Arbeitsbereich"><span style={{ left: `${(comp?.workArea?.[0] ?? 0) / duration * 100}%`, width: `${((comp?.workArea?.[1] ?? duration) - (comp?.workArea?.[0] ?? 0)) / duration * 100}%` }} /></div>
        </div>
        <div className="layer-timeline-body">
          {rows}
          {visible.length === 0 && <div className="layer-timeline-empty">{search.trim() ? "Keine passenden Ebenen." : hideShy && layers.length ? "Schüchterne Ebenen sind ausgeblendet." : comp ? "Noch keine Ebenen." : "Keine Komposition geöffnet."}</div>}
        </div>
        <div className="layer-playhead-area" aria-hidden="true"><i style={{ left: `${position / duration * 100}%` }} /></div>
      </div>
    </div>
    <footer className="layer-timeline-footer">
      <span>{layers.length} Ebenen</span><span className="layer-footer-spacer" />
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => { void execute("comp.workArea", { set: "begin" }); }}>Anfang setzen</Button>
      <Button size="sm" variant="ghost" disabled={busy || !comp} onClick={() => { void execute("comp.workArea", { set: "end" }); }}>Ende setzen</Button>
      <div className="layer-timeline-zoom"><IconButton icon={<ZoomOut size={12} />} title="Timeline verkleinern" tooltip="Mehr Zeit in der Timeline anzeigen" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom - 1))} />
        <input aria-label="Timeline-Zoom" type="range" min={1} max={8} step={1} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
        <IconButton icon={<ZoomIn size={12} />} title="Timeline vergrößern" tooltip="Einzelne Frames genauer bearbeiten" disabled={zoom === 8} onClick={() => setZoom(Math.min(8, zoom + 1))} /></div>
    </footer>
  </section>;
}
