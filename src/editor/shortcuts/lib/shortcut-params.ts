import { parseParams } from "../../lib/engine";

export function shortcutParams(command: string, value: string): Record<string, unknown> {
  if (command === "file.import") return { paths: [value], addToComp: true };
  if (command.startsWith("file.")) return { path: value };
  if (command === "layer.rename") return { name: value };
  if (command === "time.set") return { timecode: value };
  return parseParams(value || "{}");
}
