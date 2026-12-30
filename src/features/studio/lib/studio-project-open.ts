import { engineCall } from "@/editor/lib/engine";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { errorMessage } from "@/lib/error-message";
import { fileName } from "@/lib/file-name";
import type { StudioDesk } from "../types/studio-desk";
import { checkStudioMedia, createStudioProject } from "./studio-client";
import { announceEngineChange, readOpenProject } from "./studio-engine";
import { samePath } from "./studio-lists";
import { StudioFailure } from "./studio-problems";

const ACTION = "Projekt wechseln";
const MISSING = /\(os error [23]\)/;
let unused: { title: string; path: string } | null = null;

export async function newProjectFolder(title: string, stillWanted: () => boolean): Promise<string | null> {
  const path = unused?.title === title ? unused.path : await createStudioProject(title);
  unused = stillWanted() ? null : { title, path };
  return unused ? null : path;
}

export async function dropUnusedProject({ read, change }: StudioDesk, id: string) {
  const { project = null, title = "" } = read().threads[id] ?? {};
  if (project === null) return;
  const [checked] = await checkStudioMedia([project]).catch((cause: unknown) => { console.error("Die Projektdatei konnte nicht geprüft werden.", cause); return []; });
  if (checked?.problem !== "missing") return;
  unused = { title, path: project };
  change(id, () => ({ project: null }));
}

async function startProject(title: string, stillWanted: () => boolean) {
  const path = await newProjectFolder(title, stillWanted);
  if (path === null) return null;
  await engineCall("file.newProject");
  await engineCall("file.saveAs", { path });
  return path;
}

export async function openStudioProject(project: string | null, title: string, stillWanted: () => boolean): Promise<string | null> {
  try {
    if (project !== null && samePath((await readOpenProject()).path, project)) return project;
    if (!await protectUnsavedProject(ACTION, true) || !stillWanted()) return null;
  } catch (cause) { throw new StudioFailure("project", cause, "Das offene Projekt konnte nicht gesichert werden."); }
  try {
    if (project === null) return await startProject(title, stillWanted);
    await engineCall("file.open", { path: project });
    return project;
  } catch (cause) {
    if (project !== null && MISSING.test(errorMessage(cause, ""))) throw new StudioFailure("missing", null, `Die Projektdatei „${fileName(project)}“ ist nicht mehr da. Vielleicht wurde sie umbenannt oder verschoben.`);
    throw new StudioFailure("project", cause, project === null ? "Das Projekt konnte nicht angelegt werden." : "Das Projekt konnte nicht geöffnet werden.");
  } finally { await announceEngineChange(); }
}
