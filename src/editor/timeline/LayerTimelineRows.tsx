import { useCallback, useMemo, useRef } from "react";
import type { MouseEvent } from "react";
import { KeyframeMarquee } from "../keyframes/KeyframeMarquee";
import { useKeyframeMarquee } from "../keyframes/hooks/use-keyframe-marquee";
import { useGradualRows } from "./hooks/use-gradual-rows";
import { useLayerRowWindow } from "./hooks/use-layer-row-window";
import { TimelineLayerRow } from "./TimelineLayerRow";
import { TimelineLayerProperties } from "./TimelineLayerProperties";
import { layerParentOptions } from "./lib/layer-parent-options";
import { timelineLayerSelection } from "./lib/timeline-layer-selection";
import type { LayerTimelineRowsProps } from "./types/layer-rows";

const NOT_SELECTED: number[] = [];
const NOTHING_MOUNTED: readonly number[] = [];

export function LayerTimelineRows(props: LayerTimelineRowsProps) {
  const { id, comp, visible, layers, selectedLayers, selectedKeys, time, modes, duration, frameRate, busy, execute, revision, propertyTree, propertyFilter, expanded, setExpanded, cutMode, pendingCut, onCut, active, emptyMessage, viewport, body, focusRow, onKeyDown, onLeave, onClick } = props;
  const opened = useMemo(() => new Set(visible.flatMap((layer) => expanded[`${propertyFilter}:${layer.id}`] ? [layer.id] : [])), [visible, expanded, propertyFilter]);
  const { windowed, virtualizer, items, pin, top } = useLayerRowWindow({ layers: visible, opened, viewport, body, focusRow });
  const marquee = useKeyframeMarquee({ comp: comp?.id, busy, execute });
  const stackIndices = useMemo(() => new Map(layers.map((layer, index) => [layer.id, index])), [layers]);
  const groups = comp?.clipGroups;
  const grouped = useMemo(() => new Set(groups?.flat()), [groups]);
  const latest = useRef({ visible, layers, selectedLayers, propertyFilter, groups });
  latest.current = { visible, layers, selectedLayers, propertyFilter, groups };
  const requested = useRef<number[] | null>(null);
  const select = useCallback(async (layer: number, event: MouseEvent<HTMLButtonElement>) => {
    const { visible, selectedLayers, groups } = latest.current;
    const layers = timelineLayerSelection(visible, layer, requested.current ?? selectedLayers, event, groups);
    requested.current = layers;
    try { await execute("layer.select", { layers, ...(event.altKey && { single: true }) }); }
    finally { if (requested.current === layers) requested.current = null; }
  }, [execute]);
  const expand = useCallback((layer: number, open: boolean) => {
    setExpanded((current) => ({ ...current, [`${latest.current.propertyFilter}:${layer}`]: open }));
  }, [setExpanded]);
  const loadParents = useCallback((layer: number) => [{ value: "", label: "Keine" },
    ...layerParentOptions(latest.current.layers, layer).map((item) => ({ value: item.id, label: `${item.index}. ${item.name}` }))], []);

  const mounted = useMemo(() => items?.map(({ index }) => visible[index].id) ?? NOTHING_MOUNTED, [items, visible]);
  const complete = useGradualRows(mounted, { enabled: windowed, paused: virtualizer.isScrolling });
  const slots = items ?? visible.map((_, index) => ({ index, start: 0, end: 0 }));
  let previousEnd = windowed ? top : 0;
  return <div ref={body} id={id} className="layer-timeline-body" data-windowed={windowed || undefined} style={windowed ? { height: virtualizer.getTotalSize() } : undefined}
    onKeyDown={onKeyDown} onBlur={onLeave} onPointerDown={(event) => { onLeave(); marquee.begin(event); }} onClick={onClick}
    onPointerMove={marquee.move} onPointerUp={marquee.end} onPointerCancel={marquee.cancel}>
    {slots.map((slot) => {
      const layer = visible[slot.index];
      const open = expanded[`${propertyFilter}:${layer.id}`] ?? Boolean(propertyFilter && selectedLayers.includes(layer.id));
      const parentIndex = layer.parent == null ? undefined : stackIndices.get(layer.parent);
      const gap = slot.start - previousEnd;
      previousEnd = slot.end;
      return <div key={layer.id} ref={windowed ? virtualizer.measureElement : undefined} data-index={slot.index} style={gap > 0 ? { marginTop: gap } : undefined}
        onFocus={() => pin(layer.id)} onPointerDownCapture={() => pin(layer.id)}>
        <TimelineLayerRow cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} index={stackIndices.get(layer.id) ?? 0} alternate={slot.index % 2 === 1} complete={complete?.has(layer.id) ?? true}
          parentLabel={parentIndex === undefined ? undefined : `${parentIndex + 1}. ${layers[parentIndex].name}`} loadParents={loadParents} selectedLayers={selectedLayers.includes(layer.id) ? selectedLayers : NOT_SELECTED} expanded={open} modes={modes} grouped={grouped.has(layer.id)}
          duration={duration} frameRate={frameRate} busy={busy} execute={execute} onSelect={select} onExpand={expand} />
        {comp && open && <TimelineLayerProperties active={active} selectedKeys={selectedKeys} layer={layer} layers={layers} comp={comp.id} time={time} duration={duration} frameRate={frameRate} busy={busy} execute={execute} revision={revision}
          tree={layer.id === selectedLayers[0] ? propertyTree : undefined} filter={selectedLayers.includes(layer.id) ? propertyFilter : ""} />}
      </div>;
    })}
    {marquee.rect && <KeyframeMarquee rect={marquee.rect} />}
    {visible.length === 0 && emptyMessage && <div className="layer-timeline-empty">{emptyMessage}</div>}
  </div>;
}
