const EDITOR_TOOL_COMMANDS = new Set([
  "audio.normalize", "audio.duck", "clip.removeSilences", "audio.markBeats",
  "clip.speedRamp", "clip.pasteAttributes", "comp.reframe", "color.compare", "markers.list", "text.captionStyle", "keys.interpolation", "keys.velocity",
]);

const PANEL_COMMANDS = new Set(["edit.history", "color.adjust"]);

export function isEditorTool(command: string) {
  return EDITOR_TOOL_COMMANDS.has(command);
}

export function opensInterface(command: string) {
  return EDITOR_TOOL_COMMANDS.has(command) || PANEL_COMMANDS.has(command);
}
