import { engineCall } from "../../lib/engine";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ProjectBackup } from "@/types/project-backup";

export async function restoreBackup(execute: ExecuteCommand, { path, project }: ProjectBackup) {
  if (!await execute("file.open", { path })) return false;
  await engineCall("l8.adoptBackup", { path, project });
  return execute("project.summary", {});
}
