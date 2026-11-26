import { useId, useRef } from "react";
import type { KeyboardEvent } from "react";

function nextResultIndex(key: string, list: HTMLUListElement, count: number, fromSearch: boolean) {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowDown" && key !== "ArrowUp") return undefined;
  const row = fromSearch ? null : list.ownerDocument.activeElement?.closest("li");
  const position = row?.getAttribute("aria-posinset");
  const current = position ? Number(position) - 1 : row ? Array.prototype.indexOf.call(list.children, row) : -1;
  if (key === "ArrowDown") return Math.min(count - 1, current + 1);
  return current < 0 ? count - 1 : Math.max(0, current - 1);
}

export function useSearchResultNavigation<T>(items: readonly T[], focusSelector: string, onSelect: (item: T) => void, focusAfterMount?: () => void) {
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const resultsId = useId();

  function navigate(event: KeyboardEvent<HTMLInputElement | HTMLUListElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const fromSearch = event.currentTarget === searchInput.current;
    if (!fromSearch && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      searchInput.current?.focus();
      return;
    }
    if (fromSearch && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const list = results.current;
    if (!list || !items.length) return;
    const index = nextResultIndex(event.key, list, items.length, fromSearch);
    if (index === undefined) return;
    const row = focusAfterMount ? list.querySelector(`[aria-posinset="${index + 1}"]`) : list.children[index];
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
