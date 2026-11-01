import { VIEWER_SHORTCUT_COMMANDS, VIEWER_SHORTCUT_EVENT } from "../viewer/lib/viewer-shortcut-event";

export function activateViewerShortcut(command: string): boolean {
  if (!VIEWER_SHORTCUT_COMMANDS.has(command)) return false;
  const stage = document.querySelector<HTMLElement>('[aria-label="Komposition bearbeiten"]');
  if (!stage) return false;
  stage.dispatchEvent(new CustomEvent(VIEWER_SHORTCUT_EVENT, { detail: command }));
  return true;
}
