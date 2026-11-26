import { useId, useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { nextSearchResultIndex, searchResultKey } from "../../lib/search-result-navigation";

export function useLayerSearchNavigation() {
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const focusedResult = useRef<HTMLButtonElement | null>(null);

  function leaveResults() {
    focusedResult.current = null;
  }

  function returnAfterSelection(event: MouseEvent<HTMLDivElement>) {
    // Selecting a layer briefly disables its button during the engine update.
    if (event.detail === 0 && event.target === focusedResult.current) searchInput.current?.focus();
  }

  function navigate(event: KeyboardEvent<HTMLInputElement | HTMLDivElement>) {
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
    const current = fromSearch ? -1 : Array.prototype.indexOf.call(names, focusedResult.current);
    const next = nextSearchResultIndex(key, current, names.length);
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    names[next].focus();
    focusedResult.current = names[next];
  }

  return { searchInput, results, resultsId, navigate, leaveResults, returnAfterSelection };
}
