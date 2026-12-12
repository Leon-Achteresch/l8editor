const TIMELINE_INTERCHANGE_COMMANDS = new Set(["file.importTimeline", "file.exportTimeline"]);

export function isTimelineInterchangeCommand(command: string) {
  return TIMELINE_INTERCHANGE_COMMANDS.has(command);
}
