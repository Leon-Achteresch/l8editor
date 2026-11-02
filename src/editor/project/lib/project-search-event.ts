export const PROJECT_SEARCH_EVENT = "l8:project-search";

export function focusProjectSearch() {
  window.dispatchEvent(new Event(PROJECT_SEARCH_EVENT));
}
