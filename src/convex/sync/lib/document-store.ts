import { z } from "zod";
import type { DocumentStore, LocalDocument } from "../types/document";

const documentsSchema = z.array(z.object({ owner: z.string(), key: z.string(), content: z.string(), revision: z.number().int().nonnegative(), operation: z.string(), pending: z.boolean(), updatedAt: z.number().optional(), upload: z.object({ content: z.string(), operation: z.string(), baseRevision: z.number().int().nonnegative() }).optional() }));

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("l8editor-sync", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("documents", { keyPath: ["owner", "key"] });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Lokaler Projektspeicher ist blockiert."));
  });
}

export const documentStore: DocumentStore = {
  async list(owner) {
    const db = await database();
    try {
      return await new Promise<LocalDocument[]>((resolve, reject) => {
        const request = db.transaction("documents").objectStore("documents").getAll();
        request.onsuccess = () => {
          const parsed = documentsSchema.safeParse(request.result);
          if (!parsed.success) { reject(new Error("Lokaler Projektspeicher ist beschädigt.")); return; }
          resolve(parsed.data.filter(document => document.owner === owner));
        };
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  },
  async put(document) {
    const db = await database();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("documents", "readwrite");
        transaction.objectStore("documents").put(document);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Lokales Speichern abgebrochen."));
      });
    } finally { db.close(); }
  },
};
