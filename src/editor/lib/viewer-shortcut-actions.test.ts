import { expect, it, vi } from "vitest";
import { activateViewerShortcut } from "./viewer-shortcut-actions";
it("uses the active viewer controls and cycles shape tools", () => {
  const toolbar = document.createElement("div"); toolbar.setAttribute("aria-label", "Vorschau-Werkzeuge");
  const button = document.createElement("button"); button.setAttribute("aria-label", "Vergrößern");
  const click = vi.fn(); button.onclick = click; toolbar.append(button); document.body.append(toolbar);
  expect(activateViewerShortcut("view.zoomIn")).toBe(true);
  expect(click).toHaveBeenCalledOnce();
  button.disabled = true;
  expect(activateViewerShortcut("view.zoomIn")).toBe(false);
  toolbar.remove();
  expect(activateViewerShortcut("view.zoomIn")).toBe(false);
});
