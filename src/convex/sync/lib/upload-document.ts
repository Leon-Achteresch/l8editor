import { z } from "zod";
import { convexClient } from "@/convex/lib/client";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { LocalDocument } from "../types/document";

const MAX_PROJECT_BYTES = 100_000_000;
const INLINE_BYTES = 750_000;
const uploadSchema = z.object({ storageId: z.custom<Id<"_storage">>(value => typeof value === "string" && value.length > 0) });

export async function uploadDocument(owner: string, document: LocalDocument) {
  const client = convexClient;
  if (!client) throw new Error("Cloud nicht konfiguriert.");
  const args = { expectedSubject: owner, key: document.key, content: document.content, baseRevision: document.revision, operation: document.operation };
  const blob = new Blob([document.content], { type: "application/json" });
  if (blob.size > MAX_PROJECT_BYTES) throw new Error("Das Projekt überschreitet die Cloud-Grenze von 100 MB. Der lokale Stand bleibt erhalten.");
  if (blob.size <= INLINE_BYTES && document.key.startsWith("settings:")) return client.mutation(api.documents.put, args);
  const url = await client.mutation(api.documents.uploadUrl, { expectedSubject: owner });
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: blob });
  if (!response.ok) throw new Error("Projekt-Upload fehlgeschlagen. Lokale Änderungen bleiben erhalten.");
  const { storageId } = uploadSchema.parse(await response.json());
  const upload = { expectedSubject: owner, storageId };
  await client.mutation(api.documents.registerUpload, upload);
  try { return await client.mutation(api.documents.put, { ...args, content: "", storageId }); }
  finally { await client.mutation(api.documents.discardUpload, upload); }
}
