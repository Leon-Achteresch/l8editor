import type { StudioContext } from "../types/studio-context";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioQueuedMessage } from "../types/studio-thread";
import { importStudioFont } from "./studio-client";
import { currentContext } from "./studio-current-context";
import { importProblem } from "./import-problem";
import { announceEngineChange } from "./studio-engine";
import { isFontFile } from "./studio-fonts";
import { importStudioFile } from "./studio-import";
import { StudioFailure } from "./studio-problems";
import { newProjectFolder, openStudioProject } from "./studio-project-open";

const NO_FOLDER = "Das Projekt konnte nicht angelegt werden.";

function queuedMessage({ read }: StudioDesk, thread: string, message: StudioQueuedMessage) {
  return read().threads[thread]?.queue.find((queued) => queued.id === message.id) ?? message;
}

async function importedAs(id: string, file: string): Promise<Partial<StudioContext>> {
  return isFontFile(file) ? { fonts: [await importStudioFont(id, file)] } : { media: await importStudioFile(file) };
}

async function importFiles(desk: StudioDesk, id: string, message: StudioQueuedMessage, stillWanted: () => boolean) {
  const broken: string[] = [];
  for (const file of message.files) {
    if (!stillWanted()) return;
    const added = await importedAs(id, file).catch((cause: unknown) => { console.error("Eine Datei konnte nicht importiert werden.", cause); broken.push(file); return null; });
    if (!added) continue;
    const imported = ({ files, context, ...queued }: StudioQueuedMessage): StudioQueuedMessage => ({
      ...queued, files: files.filter((path) => path !== file),
      context: { ...context, media: [...context.media, ...added.media ?? []], fonts: [...context.fonts, ...added.fonts ?? []] },
    });
    desk.change(id, ({ queue }) => ({ queue: queue.map((queued) => queued.id === message.id ? imported(queued) : queued) }));
  }
  if (!broken.length || !stillWanted()) return;
  const problem = await importProblem(broken);
  if (stillWanted()) throw new StudioFailure("import", null, problem);
}

export async function prepareMessage(desk: StudioDesk, id: string, message: StudioQueuedMessage, stillWanted: () => boolean): Promise<StudioContext | null> {
  const thread = desk.read().threads[id];
  if (!thread) return null;
  const path = await openStudioProject(thread.project, thread.title, stillWanted);
  if (path === null) return null;
  if (path !== thread.project) desk.change(id, () => ({ project: path }));
  await desk.save(id);
  if (message.files.length) await importFiles(desk, id, message, stillWanted).finally(announceEngineChange);
  const context = await currentContext(queuedMessage(desk, id, message).context);
  return stillWanted() ? context : null;
}

export async function prepareInBackground(desk: StudioDesk, id: string, message: StudioQueuedMessage, stillWanted: () => boolean): Promise<StudioContext | null> {
  const thread = desk.read().threads[id];
  if (!thread) return null;
  if (thread.project === null) {
    const path = await newProjectFolder(thread.title, stillWanted).catch((cause: unknown) => { throw new StudioFailure("project", cause, NO_FOLDER); });
    if (path === null) return null;
    desk.change(id, () => ({ project: path }));
  }
  await desk.save(id);
  const fonts = message.files.filter(isFontFile);
  if (fonts.length) await importFiles(desk, id, { ...message, files: fonts }, stillWanted);
  return stillWanted() ? queuedMessage(desk, id, message).context : null;
}
