import { z } from "zod";
import { engineCall } from "../../lib/engine";
import type { ProjectFolderPreviewRequest } from "../types/project-folder-outputs";

const itemSchema = z.object({
  item: z.number().int().nonnegative(), comp: z.number().int().nonnegative(), compName: z.string(),
  relativeFolder: z.string(), before: z.string().min(1), path: z.string().min(1),
  template: z.string().min(1),
  outputs: z.array(z.string().min(1)).min(1).max(512),
});
export const projectFolderOutputsSchema = z.object({
  revision: z.number().int().nonnegative(), prefsRevision: z.number().int().nonnegative(), requestedRoot: z.string().min(1), root: z.string().min(1),
  items: z.array(itemSchema).min(1).max(100),
});

function isRelativeFolder(folder: string) {
  return folder === "" || folder.split("/").every(part => part.trim() === part && part !== "" && part !== "." && part !== ".." && !/[\\:*?"<>|\[\]#\u0000-\u001f\u007f]/.test(part));
}
function isBelowRoot(path: string, root: string) {
  if (/[\u0000-\u001f\u007f-\u009f]/.test(path)) return false;
  const separator = root.includes("\\") ? "\\" : "/";
  const prefix = root.replace(/[\\/]+$/, "") + separator;
  if (!path.startsWith(prefix)) return false;
  return path.slice(prefix.length).split(/[\\/]/).every(part => part !== "" && part !== "." && part !== "..");
}

export function parseProjectFolderOutputs(raw: unknown, request: ProjectFolderPreviewRequest) {
  const parsed = projectFolderOutputsSchema.safeParse(raw);
  if (!parsed.success) throw new Error("Ordner-Vorschau ist unvollständig oder ungültig.");
  const result = parsed.data;
  if (!/^(?:\/|[a-z]:[\\/]|\\\\)/i.test(result.root) || /[\u0000-\u001f\u007f]/.test(result.root)) throw new Error("Ordner-Vorschau enthält keinen absoluten Zielordner.");
  const ids = result.items.map(item => item.item);
  if (result.requestedRoot !== request.root || new Set(ids).size !== ids.length || ids.length !== request.items.length || ids.some(id => !request.items.includes(id))) {
    throw new Error("Ordner-Vorschau gehört nicht zur aktuellen Auswahl.");
  }
  if (result.items.some(item => !isRelativeFolder(item.relativeFolder) || !isBelowRoot(item.path, result.root) || item.outputs.some(path => !isBelowRoot(path, result.root)))) {
    throw new Error("Ordner-Vorschau enthält ungültige relative Ziele.");
  }
  return result;
}

export async function loadProjectFolderOutputs(request: ProjectFolderPreviewRequest) {
  try {
    return parseProjectFolderOutputs(await engineCall("renderQueue.previewProjectFolders", { ...request }), request);
  } catch (cause) {
    if (cause instanceof Error) throw cause;
    throw new Error(typeof cause === "string" && cause.trim() ? cause : "Ordner-Vorschau konnte nicht geladen werden.");
  }
}
