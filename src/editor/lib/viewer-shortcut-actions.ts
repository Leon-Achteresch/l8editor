const VIEWER_ACTIONS: Record<string, string> = {
  "view.zoomIn": "Vergrößern", "view.zoomOut": "Verkleinern", "view.grid": "Raster",
  "editor.fit": "Einpassen", "editor.selectTool": "Auswählen", "editor.handTool": "Hand", "editor.textTool": "Text",
};

export function activateViewerShortcut(command: string): boolean {
  const toolbar = document.querySelector('[aria-label="Vorschau-Werkzeuge"]');
  if (!toolbar) return false;
  let title = VIEWER_ACTIONS[command];
  if (command === "editor.shapeTool") title = toolbar.querySelector('[aria-label="Rechteck"]')?.getAttribute("aria-pressed") === "true" ? "Ellipse" : "Rechteck";
  if (!title) return false;
  const button = Array.from(toolbar.querySelectorAll<HTMLButtonElement>("button")).find((item) => item.getAttribute("aria-label") === title);
  if (!button || button.disabled) return false;
  button.click();
  return true;
}
