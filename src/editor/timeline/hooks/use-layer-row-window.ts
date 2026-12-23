import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { FocusLayerRow, LayerRowWindowOptions, PendingRowFocus } from "../types/layer-rows";

const WINDOW_THRESHOLD = 40;
const ESTIMATED_ROW_HEIGHT = 26;
const OVERSCAN = 6;

export function useLayerRowWindow({ layers, viewport, body, focusRow }: LayerRowWindowOptions) {
  const windowed = layers.length > WINDOW_THRESHOLD;
  const pinned = useRef<number | null>(null);
  const pending = useRef<PendingRowFocus | null>(null);
  const [reveal, setReveal] = useState(0);
  // A guide points at its layer wherever the list is scrolled.
  const guided = useGuideStore((state) => state.run?.layer ?? null);
  const getItemKey = useCallback((index: number) => layers[index].id, [layers]);
  // A new extractor makes the virtualizer mount the row to focus before the list has scrolled to it.
  const rangeExtractor = useMemo(() => (range: Range) => {
    void reveal;
    const indices = defaultRangeExtractor(range);
    const kept = [pinned.current, guided].flatMap((id) => id === null ? [] : [layers.findIndex((layer) => layer.id === id)]);
    return [...new Set([...indices, ...kept.filter((index) => index >= 0)])].sort((a, b) => a - b);
  }, [layers, reveal, guided]);
  const top = body.current?.offsetTop ?? 0;
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    enabled: windowed,
    count: layers.length,
    getScrollElement: () => viewport,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    getItemKey, rangeExtractor, overscan: OVERSCAN,
    scrollMargin: top, scrollPaddingStart: top, useFlushSync: false,
  });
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
  return { windowed, virtualizer, pin, top };
}
