import { useCallback, useRef } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import type { ProjectItemRow } from "../types/project-workspace";

const WINDOW_THRESHOLD = 100;
const ESTIMATED_ROW_HEIGHT = 28;
const ESTIMATED_PATH_ROW_HEIGHT = 43;

export function useProjectListWindow(rows: readonly ProjectItemRow[], selectedIndex: number) {
  const viewport = useRef<HTMLDivElement>(null);
  const windowed = rows.length > WINDOW_THRESHOLD;
  const withPaths = rows[0]?.folderPath !== undefined;
  const getItemKey = useCallback((index: number) =>
    withPaths ? `path:${rows[index].item.id}` : rows[index].item.id, [rows, withPaths]);
  const rangeExtractor = useCallback((range: Range) => {
    const rangeIndices = defaultRangeExtractor(range);
    // Keep the selected button mounted for Tab, jumps to either end and revealing a search hit.
    if (selectedIndex >= 0 && !rangeIndices.includes(selectedIndex)) {
      rangeIndices.push(selectedIndex);
      rangeIndices.sort((a, b) => a - b);
    }
    return rangeIndices;
  }, [selectedIndex]);
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLLIElement>({
    enabled: windowed,
    count: rows.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => withPaths ? ESTIMATED_PATH_ROW_HEIGHT : ESTIMATED_ROW_HEIGHT,
    getItemKey, rangeExtractor, overscan: 6,
    paddingStart: 4, paddingEnd: 8, useFlushSync: false,
  });
  return { viewport, windowed, virtualizer };
}
