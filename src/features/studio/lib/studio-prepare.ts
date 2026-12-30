import type { StudioContext } from "../types/studio-context";
import type { StudioDesk } from "../types/studio-desk";
import type { StudioQueuedMessage } from "../types/studio-thread";
import { currentContext } from "./studio-current-context";
import { importProblem } from "./import-problem";
import { announceEngineChange } from "./studio-engine";
import { importStudioFile } from "./studio-import";
import { StudioFailure } from "./studio-problems";
import { openStudioProject } from "./studio-project-open";

function queuedMessage({ read }: StudioDesk, thread: string, message: StudioQueuedMessage) {
  return read().threads[thread]?.queue.find((queued) => queued.id === message.id) ?? message;
}

async function importFiles(desk: StudioDesk, id: string, message: StudioQueuedMessage, stillWanted: () => boolean) {
  const broken: string[] = [];
  for (const file of message.files) {
    if (!stillWanted()) return;
    const media = await importStudioFile(file).catch((cause: unknown) => { console.error("Eine Datei konnte nicht importiert werden.", cause); broken.push(file); return null; });
    if (!media) continue;
    const imported = (queued: StudioQueuedMessage): StudioQueuedMessage => ({
      ...queued, files: queued.files.filter((path) => path !== file), context: { ...queued.context, media: [...queued.context.media, ...media] },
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
