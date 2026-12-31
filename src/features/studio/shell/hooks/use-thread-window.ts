import { useCallback } from "react";
import type { RefObject } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import type { SidebarRow } from "../types/studio-sidebar";

const WINDOW_THRESHOLD = 80;
const ROW_HEIGHTS = { project: 40, archive: 40, thread: 32, agent: 28, found: 52 } as const;
const GAP = 8;
const LABEL = 28;

export function useThreadWindow(rows: SidebarRow[], cursor: number, tree: RefObject<HTMLDivElement | null>) {
  const windowed = rows.length > WINDOW_THRESHOLD;
  const rangeExtractor = useCallback((range: Range) => {
    const indices = defaultRangeExtractor(range);
    return cursor < 0 || indices.includes(cursor) ? indices : [...indices, cursor].toSorted((left, right) => left - right);
  }, [cursor]);
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    enabled: windowed,
    count: rows.length,
    getScrollElement: () => tree.current,
    estimateSize: (index) => { const row = rows[index]; return ROW_HEIGHTS[row.kind === "thread" && row.thread.parent ? "agent" : row.kind] + (row.label ? LABEL : row.kind === "thread" && row.gap ? GAP : 0); },
    getItemKey: (index) => rows[index].id,
    rangeExtractor, overscan: 8, paddingEnd: 8, useFlushSync: false,
  });
  return { windowed, virtualizer };
}
