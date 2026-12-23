import { useCallback, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import type { FocusLayerRow, LayerRowWindowOptions, PendingRowFocus } from "../types/layer-rows";

const WINDOW_THRESHOLD = 40;
const ESTIMATED_ROW_HEIGHT = 26;
const OVERSCAN = 6;

export function useLayerRowWindow({ layers, viewport, body, focusRow }: LayerRowWindowOptions) {
  const windowed = layers.length > WINDOW_THRESHOLD;
  const pinned = useRef<number | null>(null);
  const pending = useRef<PendingRowFocus | null>(null);
  const getItemKey = useCallback((index: number) => layers[index].id, [layers]);
  const rangeExtractor = useCallback((range: Range) => {
    const indices = defaultRangeExtractor(range);
    const index = pinned.current === null ? -1 : layers.findIndex((layer) => layer.id === pinned.current);
    return index < 0 || indices.includes(index) ? indices : [...indices, index].sort((a, b) => a - b);
  }, [layers]);
  const top = body.current?.offsetTop ?? 0;
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    enabled: windowed,
    count: layers.length,
    getScrollElement: () => viewport.current,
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
    virtualizer.scrollToIndex(index, { align: "auto" });
    settleFocus();
  }, [windowed, layers, virtualizer, settleFocus]);
  const pin = useCallback((layer: number) => { pinned.current = layer; }, []);
  return { windowed, virtualizer, pin, top };
}
