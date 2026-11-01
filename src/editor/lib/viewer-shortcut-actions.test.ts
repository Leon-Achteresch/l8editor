import { expect, it, vi } from "vitest";
import { activateViewerShortcut } from "./viewer-shortcut-actions";
import { VIEWER_SHORTCUT_EVENT } from "../viewer/lib/viewer-shortcut-event";

it("reaches the viewer even when its tool menu is unmounted", () => {
  const stage = document.createElement("div");
  stage.setAttribute("aria-label", "Komposition bearbeiten");
  const receive = vi.fn();
  stage.addEventListener(VIEWER_SHORTCUT_EVENT, receive);
  document.body.append(stage);
  expect(activateViewerShortcut("editor.textTool")).toBe(true);
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({ detail: "editor.textTool" }));
  expect(activateViewerShortcut("editor.unknown")).toBe(false);
  stage.remove();
  expect(activateViewerShortcut("editor.textTool")).toBe(false);
});
