import type { ExecuteCommand } from "../inspector/types/properties";

export async function startProject(execute: ExecuteCommand) {
  if (!await execute("file.newProject", {})) return false;
  return execute("comp.new", { name: "Hauptkomposition", width: 1920, height: 1080, frameRate: 30, duration: 5 });
}
