import { compositionDefaults } from "../composition/lib/composition-defaults";
import type { ExecuteCommand } from "../inspector/types/properties";

export async function startProject(execute: ExecuteCommand) {
  if (!await execute("file.newProject", {})) return false;
  return execute("comp.new", { name: "Hauptkomposition", ...compositionDefaults() });
}
