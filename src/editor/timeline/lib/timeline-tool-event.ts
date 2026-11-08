export const TIMELINE_TOOL_EVENT = "l8:timeline-tool";

const CANVAS_TOOL_COMMANDS = ["editor.handTool", "editor.textTool", "editor.shapeTool"];

export function activateTimelineTool(command: string): boolean {
  if (CANVAS_TOOL_COMMANDS.includes(command)) {
    document.dispatchEvent(new CustomEvent(TIMELINE_TOOL_EVENT, { detail: "editor.cancelCut" }));
    return false;
  }
  if (!["editor.cutTool", "editor.selectTool", "editor.cancelCut"].includes(command)) return false;
  document.dispatchEvent(new CustomEvent(TIMELINE_TOOL_EVENT, { detail: command }));
  return command !== "editor.selectTool";
}
