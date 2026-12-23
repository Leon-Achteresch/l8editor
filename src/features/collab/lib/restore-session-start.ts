import type { ExecuteCommand } from "@/editor/inspector/types/properties";
import { restoreBackup } from "@/editor/session/lib/restore-backup";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { ProjectBackup } from "@/types/project-backup";
import { closeSession } from "./collab-api";

export async function restoreSessionStart(execute: ExecuteCommand, backup: ProjectBackup) {
  try {
    if (await restoreBackup(execute, backup)) await closeSession();
  } catch (cause) {
    toast.error(errorMessage(cause, "Der Stand vor der Sitzung konnte nicht geöffnet werden."));
  }
}
