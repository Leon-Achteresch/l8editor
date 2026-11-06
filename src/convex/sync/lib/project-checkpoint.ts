import { restoreBrowserSettings, saveBrowserSettings } from "./browser-settings";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { readWorkspaceDocument, saveWorkspaceDocument, workspaceSyncActive, listWorkspaceDocuments, prepareWorkspaceRestore, workspaceSession } from "./workspace-sync";

const checkpointSchema = z.object({ project: z.string(), path: z.string().nullable(), preferences: z.record(z.string(), z.unknown()).optional(), keymaps: z.record(z.string(), z.unknown()).optional(), projectKey: z.string().optional() });

let projectKey: string = crypto.randomUUID();

export async function restoreProjectCheckpoint() {
  const session = workspaceSession();
  await prepareWorkspaceRestore();
  if (session !== workspaceSession()) return;
  await restoreBrowserSettings();
  const settings = await readWorkspaceDocument("settings:engine");
  if (session !== workspaceSession()) return;
  if (settings) await engineCall("l8.workspaceSettingsRestore", z.object({ preferences: z.record(z.string(), z.unknown()), keymaps: z.record(z.string(), z.unknown()).optional() }).parse(JSON.parse(settings)));
  const content = await readWorkspaceDocument("workspace:active");
  if (!content) {
    projectKey = crypto.randomUUID();
    if (session) await engineCall("file.newProject");
    return;
  }
  if (session !== workspaceSession()) return;
  const checkpoint = checkpointSchema.parse(JSON.parse(content));
  await engineCall("l8.workspaceRestore", checkpoint);
  projectKey = checkpoint.projectKey ?? crypto.randomUUID();
}

export async function saveProjectCheckpoint(replaced = false) {
  if (!workspaceSyncActive()) return;
  const session = workspaceSession();
  await saveBrowserSettings();
  const checkpoint = checkpointSchema.parse(await engineCall("l8.workspaceCapture"));
  if (session !== workspaceSession()) return;
  if (replaced) projectKey = crypto.randomUUID();
  if (checkpoint.preferences) await saveWorkspaceDocument("settings:engine", JSON.stringify({ preferences: checkpoint.preferences, keymaps: checkpoint.keymaps }), session);
  const content = JSON.stringify({ project: checkpoint.project, path: checkpoint.path, projectKey });
  await saveWorkspaceDocument(`project:${projectKey}`, content, session);
  await saveWorkspaceDocument("workspace:active", content, session);
}

export async function listProjectCheckpoints() {
  const documents = await listWorkspaceDocuments();
  return documents.filter(document => document.key.startsWith("project:")).flatMap(document => {
    const parsed = checkpointSchema.safeParse(JSON.parse(document.content));
    if (!parsed.success) return [];
    return [{ path: parsed.data.path ?? `convex:${document.key}/Unbenannt.ecproj`, openedAt: document.updatedAt ?? 0 }];
  });
}

export async function openProjectCheckpoint(path: string) {
  const session = workspaceSession();
  const documents = await listWorkspaceDocuments();
  for (const document of documents.filter(item => item.key.startsWith("project:")).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))) {
    const checkpoint = checkpointSchema.parse(JSON.parse(document.content));
    if ((checkpoint.path ?? `convex:${document.key}/Unbenannt.ecproj`) !== path) continue;
    if (session !== workspaceSession()) return false;
    await engineCall("l8.workspaceRestore", checkpoint);
    projectKey = checkpoint.projectKey ?? document.key.slice("project:".length);
    return true;
  }
  return false;
}
