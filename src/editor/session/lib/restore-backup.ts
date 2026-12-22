import { engineCall } from "../../lib/engine";
import { forgetRecentProject } from "../../overview/lib/recent-projects";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ProjectBackup } from "@/types/project-backup";

export async function restoreBackup(execute: ExecuteCommand, { path, project }: ProjectBackup) {
  if (!await execute("file.open", { path })) return false;
  try {
    await engineCall("l8.adoptBackup", { path, project });
    return await execute("project.summary", {});
  } finally { forgetRecentProject(path); }
}
