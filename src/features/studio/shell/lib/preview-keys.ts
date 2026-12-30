const STUDIO = ".studio-workspace";
const PREVIEW = ".studio-preview";
const WITHOUT_PREVIEW = new Set(["file.open", "file.save", "file.saveAs", "file.incrementAndSave", "file.saveCopy", "file.newProject", "file.closeProject", "renderQueue.export"]);

let pressed: Element | null = null;

export function rememberPress({ target }: PointerEvent) {
  if (target instanceof Element && target.closest(".app-shell")) pressed = target.closest(PREVIEW);
}

function leavesVideoAlone(command: string) {
  return command.startsWith("app.") || command.startsWith("help.") || WITHOUT_PREVIEW.has(command);
}

export function studioAllowsShortcut(command?: string) {
  if (!document.querySelector(STUDIO) || (command !== undefined && leavesVideoAlone(command))) return true;
  if (command === "playback.toggle") return document.querySelector(PREVIEW) !== null;
  const active = document.activeElement;
  return active === null || active === document.body ? pressed?.isConnected === true : active.closest(PREVIEW) !== null;
}
