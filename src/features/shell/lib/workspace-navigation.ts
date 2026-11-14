export const WORKSPACE_SECTIONS = [
  { label: "Bibliothek", selector: ".library-panel", icon: "project" },
  { label: "Komposition", selector: ".composition-panel", icon: "composition" },
  { label: "Timeline", selector: ".timeline-workspace", icon: "timeline" },
  { label: "Eigenschaften", selector: ".inspector", icon: "properties" },
] as const;

export function focusWorkspaceSection(selector: string) {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;
  if (!target.matches("input,textarea,button,a[href],select,[tabindex]")) target.tabIndex = -1;
  target.scrollIntoView({ block: "nearest", behavior: "instant" });
  target.focus({ preventScroll: true });
}
