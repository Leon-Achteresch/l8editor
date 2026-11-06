import type { DocumentStore, LocalDocument, SyncedDocument, DocumentAcknowledgement } from "../types/document";

/** Serialize local writes and acknowledgements so edits made during uploads survive. */
export function createDocumentSync(store: DocumentStore, owner: string, upload: (document: LocalDocument) => Promise<DocumentAcknowledgement>) {
  let tail: Promise<unknown> = Promise.resolve();
  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.catch(() => undefined);
    return result;
  }
  return {
    read: () => serialize(() => store.list(owner)),
    write: (key: string, content: string) => serialize(async () => {
      const previous = (await store.list(owner)).find(document => document.key === key);
      if (previous?.content === content) return;
      await store.put({ upload: previous?.upload, owner, key, content, revision: previous?.revision ?? 0, pending: true, updatedAt: Date.now(), operation: crypto.randomUUID() });
    }),
    async flush() {
      const documents = await serialize(() => store.list(owner));
      for (const document of documents.filter(document => document.pending || document.upload)) {
        const sending = await serialize(async () => {
          const current = (await store.list(owner)).find(item => item.key === document.key);
          if (!current || (!current.pending && !current.upload)) return null;
          const upload = current.upload ?? { content: current.content, operation: current.operation, baseRevision: current.revision };
          if (!current.upload) await store.put({ ...current, upload });
          return { ...current, upload, content: upload.content, operation: upload.operation, revision: upload.baseRevision };
        });
        if (!sending) continue;
        const result = await upload(sending);
        await serialize(async () => {
          const current = (await store.list(owner)).find(item => item.key === document.key);
          if (!current || current.upload?.operation !== sending.operation) return;
          const { upload: acknowledged, ...rest } = current;
          await store.put({ ...rest, revision: result.revision, pending: current.operation !== acknowledged.operation });
        });
      }
    },
    hydrate: (documents: SyncedDocument[], replaceClean = true) => serialize(async () => {
      const local = await store.list(owner);
      for (const document of documents) {
        const existing = local.find(item => item.key === document.key);
        if (existing && (existing.pending || !replaceClean)) continue;
        await store.put({ ...document, owner, pending: false });
      }
    }),
  };
}
