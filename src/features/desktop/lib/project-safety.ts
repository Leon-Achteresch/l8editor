import { message } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { START_COMPOSITION_NAME } from "@/editor/lib/start-project";
import { resolveFileCommand } from "./file-dialogs";
import { withinTime } from "./within-time";
import { ProjectSaveError } from "./project-save-error";
import { commitEditorDrafts, refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import type { ProjectSafetyOptions } from "../types/project-safety";

const projectSafetySchema = z.object({
  dirty: z.boolean(), path: z.string().nullable(), undo: z.array(z.string()).default([]),
  items: z.array(z.object({ type: z.string(), name: z.string(), layers: z.number().optional() })).default([]),
});

function isUntouchedStart({ path, undo, items: [first, ...others] }: z.infer<typeof projectSafetySchema>) {
  return path === null && undo.length === 1 && undo[0] === "New Composition"
    && first?.type === "Composition" && first.name === START_COMPOSITION_NAME && first.layers === 0 && others.length === 0;
}

async function readProject(options: ProjectSafetyOptions) {
  if (!options.draftsPrepared && !await commitEditorDrafts()) return null;
  return projectSafetySchema.parse(await engineCall("project.summary"));
}

export async function protectUnsavedProject(action: string, allowDiscard = false, options: ProjectSafetyOptions = {}) {
  const project = await withinTime(readProject(options), options.readyTimeoutMs);
  if (!project) return false;
  if (!project.dirty || isUntouchedStart(project)) return true;
  const choice = await message(`Das Projekt enthält ungespeicherte Änderungen. Vor „${action}“ speichern?`, {
    title: "Ungespeicherte Änderungen", kind: "warning",
    buttons: allowDiscard ? { yes: "Speichern", no: "Verwerfen", cancel: "Abbrechen" } : { ok: "Speichern", cancel: "Abbrechen" },
  });
  if (allowDiscard && choice === "Verwerfen") return true;
  if (!["Speichern", "Ok", "Yes"].includes(choice)) return false;
  const params = await resolveFileCommand("file.save", {}, project.path);
  if (!params) return false;
  await engineCall("file.save", params).catch((cause: unknown) => { throw new ProjectSaveError(cause); });
  const saved = projectSafetySchema.parse(await engineCall("project.summary"));
  if (saved.dirty) throw new Error("Das Projekt konnte nicht vollständig gespeichert werden.");
  if (!options.draftsPrepared) await refreshSavedEditorState();
  return true;
}
