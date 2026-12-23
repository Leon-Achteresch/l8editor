import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { defaultRangeExtractor, measureElement, useVirtualizer } from "@tanstack/react-virtual";
import type { Range, VirtualItem, Virtualizer } from "@tanstack/react-virtual";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { FocusLayerRow, LayerRowWindowOptions, PendingRowFocus } from "../types/layer-rows";

const WINDOW_THRESHOLD = 40;
const ESTIMATED_ROW_HEIGHT = 26;
const OVERSCAN = 6;

function measureShownRow(row: HTMLDivElement, entry: ResizeObserverEntry | undefined, virtualizer: Virtualizer<HTMLDivElement, HTMLDivElement>) {
  return measureElement(row, entry, virtualizer) || virtualizer.measurementsCache[virtualizer.indexFromElement(row)]?.size || ESTIMATED_ROW_HEIGHT;
}

export function useLayerRowWindow({ layers, opened, viewport, body, focusRow }: LayerRowWindowOptions) {
  const windowed = layers.length > WINDOW_THRESHOLD;
  const pinned = useRef<number | null>(null);
  const pending = useRef<PendingRowFocus | null>(null);
  const [reveal, setReveal] = useState(0);
  const guided = useGuideStore((state) => state.run?.layer ?? null);
  const getItemKey = useCallback((index: number) => layers[index].id, [layers]);
  const rangeExtractor = useMemo(() => (range: Range) => {
    void reveal;
    const indices = defaultRangeExtractor(range);
    const kept = layers.flatMap((layer, index) => layer.id === pinned.current || layer.id === guided || opened.has(layer.id) ? [index] : []);
    return [...new Set([...indices, ...kept])].sort((a, b) => a - b);
  }, [layers, opened, reveal, guided]);
  const shownTop = useRef(0);
  if (body.current?.offsetParent) shownTop.current = body.current.offsetTop;
  const top = shownTop.current;
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    enabled: windowed,
    count: layers.length,
    getScrollElement: () => viewport,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    measureElement: measureShownRow,
    getItemKey, rangeExtractor, overscan: OVERSCAN,
    scrollMargin: top, scrollPaddingStart: top, useFlushSync: false,
  });
  const shown = useRef<VirtualItem[]>([]);
  const measured = windowed ? virtualizer.getVirtualItems() : [];
  if (measured.length > 0) shown.current = measured;
  else if (shown.current.some(({ index }) => index >= layers.length)) shown.current = [];
  const settleFocus = useCallback(() => {
    const next = pending.current;
    const button = next && body.current?.querySelector<HTMLButtonElement>(`[data-index="${next.index}"] button.layer-name:enabled`);
    if (!button) return;
    pending.current = null;
    button.focus();
    next.onFocus(button);
  }, [body]);
  useLayoutEffect(settleFocus);
  useImperativeHandle<FocusLayerRow | null, FocusLayerRow | null>(focusRow, () => !windowed ? null : (index, onFocus) => {
    pinned.current = layers[index].id;
    pending.current = { index, onFocus };
    setReveal((count) => count + 1);
    virtualizer.scrollToIndex(index, { align: "auto" });
  }, [windowed, layers, virtualizer]);
  const pin = useCallback((layer: number) => { pinned.current = layer; }, []);
  return { windowed, virtualizer, items: windowed ? shown.current : null, pin, top };
}
