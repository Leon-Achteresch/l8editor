import { useCallback, useMemo, useRef } from "react";
import type { MouseEvent } from "react";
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
  const { windowed, virtualizer, pin, top } = useLayerRowWindow({ layers: visible, viewport, body, focusRow });
  const stackIndices = useMemo(() => new Map(layers.map((layer, index) => [layer.id, index])), [layers]);
  const latest = useRef({ visible, layers, selectedLayers, propertyFilter });
  latest.current = { visible, layers, selectedLayers, propertyFilter };
  const select = useCallback((layer: number, event: MouseEvent<HTMLButtonElement>) => {
    const { visible, selectedLayers } = latest.current;
    void execute("layer.select", { layers: timelineLayerSelection(visible, layer, selectedLayers, event) });
  }, [execute]);
  const expand = useCallback((layer: number, open: boolean) => {
    setExpanded((current) => ({ ...current, [`${latest.current.propertyFilter}:${layer}`]: open }));
  }, [setExpanded]);
  const loadParents = useCallback((layer: number) => [{ value: "", label: "Keine" },
    ...layerParentOptions(latest.current.layers, layer).map((item) => ({ value: item.id, label: `${item.index}. ${item.name}` }))], []);

  const items = windowed ? virtualizer.getVirtualItems() : null;
  const mounted = useMemo(() => items?.map(({ index }) => visible[index].id) ?? NOTHING_MOUNTED, [items, visible]);
  // Scrolling mounts many rows at once: they show what identifies a layer first and get their many controls once it stops.
  const complete = useGradualRows(mounted, { enabled: windowed, paused: virtualizer.isScrolling });
  const slots = items ?? visible.map((_, index) => ({ index, start: 0, end: 0 }));
  let previousEnd = windowed ? top : 0;
  return <div ref={body} id={id} className="layer-timeline-body" data-windowed={windowed || undefined} style={windowed ? { height: virtualizer.getTotalSize() } : undefined}
    onKeyDown={onKeyDown} onBlur={onLeave} onPointerDown={onLeave} onClick={onClick}>
    {slots.map((slot) => {
      const layer = visible[slot.index];
      const open = expanded[`${propertyFilter}:${layer.id}`] ?? Boolean(propertyFilter && selectedLayers.includes(layer.id));
      const parentIndex = layer.parent == null ? undefined : stackIndices.get(layer.parent);
      const gap = slot.start - previousEnd;
      previousEnd = slot.end;
      return <div key={layer.id} ref={windowed ? virtualizer.measureElement : undefined} data-index={slot.index} style={gap > 0 ? { marginTop: gap } : undefined}
        onFocus={() => pin(layer.id)} onPointerDownCapture={() => pin(layer.id)}>
        <TimelineLayerRow cutMode={cutMode} pendingCut={pendingCut} onCut={onCut} layer={layer} index={stackIndices.get(layer.id) ?? 0} alternate={slot.index % 2 === 1} complete={complete?.has(layer.id) ?? true}
          parentLabel={parentIndex === undefined ? undefined : `${parentIndex + 1}. ${layers[parentIndex].name}`} loadParents={loadParents} selectedLayers={selectedLayers.includes(layer.id) ? selectedLayers : NOT_SELECTED} expanded={open} modes={modes}
          duration={duration} frameRate={frameRate} busy={busy} execute={execute} onSelect={select} onExpand={expand} />
        {comp && open && <TimelineLayerProperties active={active} selectedKeys={selectedKeys} layer={layer} comp={comp.id} time={time} duration={duration} frameRate={frameRate} busy={busy} execute={execute} revision={revision}
          tree={layer.id === selectedLayers[0] ? propertyTree : undefined} filter={selectedLayers.includes(layer.id) ? propertyFilter : ""} />}
      </div>;
    })}
    {visible.length === 0 && <div className="layer-timeline-empty">{emptyMessage}</div>}
  </div>;
}
