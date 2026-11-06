import { saveProjectCheckpoint } from "@/convex/sync/lib/project-checkpoint";
import { workspaceSyncActive } from "@/convex/sync/lib/workspace-sync";
import { message } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { resolveFileCommand } from "./file-dialogs";
import { ProjectBusyError } from "./project-busy-error";
import { commitEditorDrafts, refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import type { ProjectSafetyOptions } from "../types/project-safety";

const projectSafetySchema = z.object({ dirty: z.boolean(), path: z.string().nullable() });

async function readProject(options: ProjectSafetyOptions) {
  if (!options.draftsPrepared && !await commitEditorDrafts()) return null;
  return projectSafetySchema.parse(await engineCall("project.summary"));
}

function withinTime<T>(work: Promise<T>, timeoutMs: number | undefined) {
  if (timeoutMs === undefined) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ProjectBusyError()), timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export async function protectUnsavedProject(action: string, allowDiscard = false, options: ProjectSafetyOptions = {}) {
  const project = await withinTime(readProject(options), options.readyTimeoutMs);
  if (!project) return false;
  if (workspaceSyncActive()) {
    await withinTime(saveProjectCheckpoint(), options.readyTimeoutMs);
    return true;
  }
  if (!project.dirty) return true;
  const choice = await message(`Das Projekt enthält ungespeicherte Änderungen. Vor „${action}“ speichern?`, {
    title: "Ungespeicherte Änderungen", kind: "warning",
    buttons: allowDiscard ? { yes: "Speichern", no: "Verwerfen", cancel: "Abbrechen" } : { ok: "Speichern", cancel: "Abbrechen" },
  });
  if (allowDiscard && choice === "Verwerfen") return true;
  if (!["Speichern", "Ok", "Yes"].includes(choice)) return false;
  const params = await resolveFileCommand("file.save", {}, project.path);
  if (!params) return false;
  await engineCall("file.save", params);
  const saved = projectSafetySchema.parse(await engineCall("project.summary"));
  if (saved.dirty) throw new Error("Das Projekt konnte nicht vollständig gespeichert werden.");
  if (!options.draftsPrepared) await refreshSavedEditorState();
  return true;
}
