import { timelineTimecode } from "../../../timeline/lib/timeline-timecode";
import type { FrameExportComp } from "../types/frame-export";

export const FRAME_EXPORT_COMMAND = "comp.saveFrameAs";
export const FRAME_EXPORT_HIDDEN_COMMANDS = ["comp.saveFrameAsPsd", "comp.saveFrameAsExr"] as const;

export const FRAME_EXPORT_FILTERS = [
  { name: "PNG", extensions: ["png"] },
  { name: "Photoshop mit Ebenen", extensions: ["psd"] },
  { name: "OpenEXR mit Ebenen", extensions: ["exr"] },
];

const COMMAND_BY_EXTENSION: Record<string, string> = {
  png: FRAME_EXPORT_COMMAND,
  psd: "comp.saveFrameAsPsd",
  exr: "comp.saveFrameAsExr",
};

const UNSAFE_FILE_CHARACTERS = /[\\/:*?"<>|]/g;

export function isFrameExportCommand(command: string) {
  return command === FRAME_EXPORT_COMMAND || (FRAME_EXPORT_HIDDEN_COMMANDS as readonly string[]).includes(command);
}

export function frameExportCommand(path: string) {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  return COMMAND_BY_EXTENSION[extension] ?? null;
}

export function frameExportFileName(comp: FrameExportComp, time: number) {
  const timecode = timelineTimecode(time, comp.frameRate).replaceAll(":", "-");
  return `${comp.name} ${timecode}`.replace(UNSAFE_FILE_CHARACTERS, "-") + ".png";
}
