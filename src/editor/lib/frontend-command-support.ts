import { VIEWER_SHORTCUT_COMMANDS } from "../viewer/lib/viewer-shortcut-event";

export const HIDDEN_COMMANDS = new Set(["help.docs", "expr.reveal", "variants.plan", "file.timelineFormats", "footage.missing", "footage.relink", "file.relinkFootage", "audio.speechMix", "color.state", "markers.set", "markers.nested", "audio.peaks", "audio.loudness", "audio.silences", "audio.beats", "edit.history.list", "edit.history.goto", "comp.saveFrameAsPsd", "comp.saveFrameAsExr", "layer.align", "layer.distribute", "transition.apply", "transition.edit", "layer.fade", "audio.setFades"]);
const APP_COMMANDS = new Set(["app.commandPalette", "app.keyboardShortcuts", "app.find", "app.settings"]);

const OTHER_WINDOWS = /^(window|help)\./;
const NATIVE_QUIT = "app.quit";

export function worksInEditor(command: string) {
  return !OTHER_WINDOWS.test(command) && command !== NATIVE_QUIT && !HIDDEN_COMMANDS.has(command) && !unsupportedFrontendCommand(command);
}

export function unsupportedFrontendCommand(command: string) {
  if (command.startsWith("view.")) return !VIEWER_SHORTCUT_COMMANDS.has(command);
  if (command.startsWith("app.")) return !APP_COMMANDS.has(command);
  return command === "comp.miniFlowchart";
}
