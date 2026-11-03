const PANEL_SELECTORS: Record<string, string> = {
  Timeline: ".timeline-workspace", Composition: ".composition-panel", Project: ".project-workspace",
};

export function shortcutScopeActive(scope: string) {
  const selector = PANEL_SELECTORS[scope];
  if (!selector) return true;
  return Boolean(document.activeElement?.closest(selector));
}

export function shortcutScopePriority(scope: string) {
  return PANEL_SELECTORS[scope] ? (shortcutScopeActive(scope) ? 1 : -1) : 0;
}
