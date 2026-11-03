export const TIMELINE_TOOL_EVENT = "l8:timeline-tool";

export function activateTimelineTool(command: string): boolean {
  if (!["editor.cutTool", "editor.selectTool", "editor.cancelCut"].includes(command)) return false;
  document.dispatchEvent(new CustomEvent(TIMELINE_TOOL_EVENT, { detail: command }));
  return command !== "editor.selectTool";
}
