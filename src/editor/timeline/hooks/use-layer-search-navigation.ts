import { useCallback, useId, useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { nextSearchResultIndex, searchResultKey } from "../../lib/search-result-navigation";
import type { FocusLayerRow } from "../types/layer-rows";

export function useLayerSearchNavigation(count: number) {
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const focusRow = useRef<FocusLayerRow | null>(null);
  const resultsId = useId();
  const focusedResult = useRef<HTMLButtonElement | null>(null);

  const leaveResults = useCallback(() => {
    focusedResult.current = null;
  }, []);

  const returnAfterSelection = useCallback((event: MouseEvent<HTMLDivElement>) => {
    // Selecting a layer briefly disables its button during the engine update.
    if (event.detail === 0 && event.target === focusedResult.current) searchInput.current?.focus();
  }, []);

  const navigate = useCallback((event: KeyboardEvent<HTMLInputElement | HTMLDivElement>) => {
    const fromSearch = event.currentTarget === searchInput.current;
    // Timeline shortcuts keep ownership unless focus came from the search field.
    if (!fromSearch && event.target !== focusedResult.current) return;
    const key = searchResultKey(event.nativeEvent, fromSearch);
    if (!key) return;
    if (key === "Enter" || key === " ") {
      // Let the button activate normally without also triggering playback.
      event.stopPropagation();
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      searchInput.current?.focus();
      return;
    }
    const names = results.current?.querySelectorAll<HTMLButtonElement>("button.layer-name:enabled");
    if (!names?.length) return;
    const windowed = focusRow.current;
    const row = fromSearch ? undefined : focusedResult.current?.closest<HTMLElement>("[data-index]")?.dataset.index;
    const next = nextSearchResultIndex(key, row === undefined ? -1 : Number(row), count);
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (windowed) { windowed(next, (button) => { focusedResult.current = button; }); return; }
    names[next].focus();
    focusedResult.current = names[next];
  }, [count]);

  return { searchInput, results, focusRow, resultsId, navigate, leaveResults, returnAfterSelection };
}
