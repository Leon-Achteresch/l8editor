import { z } from "zod";
import { useBackupRequest } from "@/stores/backup-request-store";
import { useProjectStore } from "@/stores/project-store";
import type { ProjectBackup } from "@/types/project-backup";
import { engineCall } from "../../lib/engine";
import type { ExecuteCommand } from "../../inspector/types/properties";
import { forgetRecentProject } from "../../overview/lib/recent-projects";

const adoptedSchema = z.object({ savedAt: z.number(), projectNewer: z.boolean() }).nullish();

export async function restoreBackup(execute: ExecuteCommand, { path, project }: ProjectBackup) {
  if (!await execute("file.open", { path })) return false;
  try {
    const adopted = adoptedSchema.parse(await engineCall("l8.adoptBackup", { path, project }));
    const shown = await execute("project.summary", {});
    useBackupRequest.getState().showOpened(adopted?.projectNewer && project ? { savedAt: adopted.savedAt, epoch: useProjectStore.getState().epoch, project } : null);
    return shown;
  } finally { forgetRecentProject(path); }
}
