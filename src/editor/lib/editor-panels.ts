import { focusWorkspaceSection } from "@/features/shell/lib/workspace-navigation";

export const EDITOR_PANELS = [
  { label: "Projekt", selector: ".project-workspace" },
  { label: "Komposition", selector: ".composition-panel" },
  { label: "Timeline", selector: ".timeline-workspace" },
  { label: "Eigenschaften", selector: ".inspector" },
  { label: "Vorschau", selector: ".preview-panel" },
] as const;

export function focusEditorPanel(selector: string) {
  focusWorkspaceSection(selector);
}

export function openEditorNotices() {
  document.querySelector<HTMLButtonElement>(".legal-notices-button")?.click();
}
