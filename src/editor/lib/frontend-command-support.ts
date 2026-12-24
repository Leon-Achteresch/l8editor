import { VIEWER_SHORTCUT_COMMANDS } from "../viewer/lib/viewer-shortcut-event";

export const HIDDEN_COMMANDS = new Set(["help.docs", "expr.reveal", "variants.plan", "file.timelineFormats", "footage.missing", "footage.relink", "file.relinkFootage", "audio.speechMix", "color.state", "markers.set", "markers.nested", "audio.peaks", "audio.loudness", "audio.silences", "audio.beats", "edit.history.list", "edit.history.goto", "comp.saveFrameAsPsd", "comp.saveFrameAsExr", "layer.align", "layer.distribute", "transition.apply", "transition.edit", "layer.fade", "audio.setFades", "layer.mask.shape", "track.motion",
  "anim.browsePresets", "comp.flowchart", "effect.manage", "file.newFromTemplate", "layer.openLayer", "layer.style.options", "playback.audio", "playback.cacheWhenIdle", "project.deleteWithoutConfirmation"]);
const APP_COMMANDS = new Set(["app.commandPalette", "app.keyboardShortcuts", "app.find", "app.settings"]);

export const OTHER_WINDOWS = /^(window|help)\./;
const NATIVE_QUIT = "app.quit";

function parameterNames(params: string) {
  const names: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of params.slice(params.indexOf("{") + 1)) {
    if ("{[(".includes(character)) depth += 1;
    if ("}])".includes(character)) depth -= 1;
    if (depth < 0) break;
    if (character === "," && depth === 0) { names.push(current); current = ""; }
    else current += character;
  }
  return [...names, current].map((name) => name.trim()).filter(Boolean);
}

export function needsParameters(params: string) {
  return parameterNames(params).some((name) => !/^[^:(]*\?/.test(name));
}

export function asksForName(params: string) {
  return /\bname[,}]|\bpath[,}]|\bpaths[,}]/.test(params);
}

export function worksInEditor(command: string) {
  return !OTHER_WINDOWS.test(command) && command !== NATIVE_QUIT && !HIDDEN_COMMANDS.has(command) && !unsupportedFrontendCommand(command);
}

export function unsupportedFrontendCommand(command: string) {
  if (command.startsWith("view.")) return !VIEWER_SHORTCUT_COMMANDS.has(command);
  if (command.startsWith("app.")) return !APP_COMMANDS.has(command);
  return command === "comp.miniFlowchart";
}
