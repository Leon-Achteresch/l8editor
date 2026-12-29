import { useId, useRef } from "react";
import type { KeyboardEvent } from "react";
import { nextSearchResultIndex, searchResultKey } from "../lib/search-result-navigation";

function focusedResultIndex(list: HTMLUListElement, fromSearch: boolean) {
  const row = fromSearch ? null : list.ownerDocument.activeElement?.closest("li");
  const position = row?.getAttribute("aria-posinset");
  return position ? Number(position) - 1 : row ? Array.prototype.indexOf.call(list.children, row) : -1;
}

export function useSearchResultNavigation<T>(items: readonly T[], focusSelector: string, onSelect: (item: T) => void, focusAfterMount?: () => void) {
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const resultsId = useId();

  function navigate(event: KeyboardEvent<HTMLInputElement | HTMLUListElement>) {
    const fromSearch = event.currentTarget === searchInput.current;
    const key = searchResultKey(event.nativeEvent, fromSearch);
    if (!key) return;
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      searchInput.current?.focus();
      return;
    }
    const list = results.current;
    if (!list || !items.length) return;
    const index = nextSearchResultIndex(key, focusedResultIndex(list, fromSearch), items.length);
    if (index === undefined) return;
    const row = list.querySelector(`[aria-posinset="${index + 1}"]`) ?? (focusAfterMount ? null : list.children[index]);
    const target = row?.querySelector<HTMLElement>(focusSelector);
    if (!target && !focusAfterMount) return;
    event.preventDefault();
    event.stopPropagation();
    if (!target) focusAfterMount?.();
    onSelect(items[index]);
    target?.focus();
  }

  return { searchInput, results, resultsId, navigate };
}
