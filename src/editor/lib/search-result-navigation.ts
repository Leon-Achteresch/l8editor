export function searchResultKey(event: KeyboardEvent, fromSearch: boolean) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { key } = event;
  if (key === "ArrowUp" || key === "ArrowDown") return key;
  if (!fromSearch && (key === "Home" || key === "End" || key === "Escape" || key === "Enter" || key === " ")) return key;
}

export function nextSearchResultIndex(key: string, current: number, count: number) {
  if (!count) return;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return Math.min(count - 1, current + 1);
  if (key === "ArrowUp") return current < 0 ? count - 1 : Math.max(0, current - 1);
}
