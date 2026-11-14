import { errorMessage } from "@/lib/error-message";
import { useUiStore } from "@/stores/ui-store";
import { uploadDocument } from "./upload-document";
import { saveBrowserSettings } from "./browser-settings";
import { toast } from "sonner";
import { convexClient } from "@/convex/lib/client";
import { api } from "../../../../convex/_generated/api";
import { documentStore } from "./document-store";
import { createDocumentSync } from "./document-sync";

const SYNC_INTERVAL_MS = 10_000;
const INITIAL_CLOUD_WAIT_MS = 750;

let current: ReturnType<typeof createDocumentSync> | null = null;
let hydration: Promise<void> = Promise.resolve();
let freezeHydration = () => {};

export function startWorkspaceSync(owner: string) {
  const client = convexClient;
  if (!client) return () => {};
  const sync = createDocumentSync(documentStore, owner, document => uploadDocument(owner, document));
  current = sync;
  const downloads = new AbortController();
  let active = true;
  let flushing = false;
  let opened = false;
  freezeHydration = () => { opened = true; };
  const flush = async () => {
    if (!active || flushing) return;
    flushing = true;
    try { await saveBrowserSettings(); await sync.flush(); }
    catch (error) { toast.error(errorMessage(error, "Cloud-Abgleich fehlgeschlagen. Lokale Änderungen bleiben erhalten."), { id: "workspace-sync" }); }
    finally { flushing = false; }
  };
  // Pull once per session. Remote updates never replace an active editing session.
  hydration = client.query(api.documents.list, {}).then(async documents => Promise.all((active ? documents : []).map(async document => {
    if (!document.storageId) return document;
    if (!document.downloadUrl) throw new Error("Gespeichertes Projekt fehlt.");
    const response = await fetch(document.downloadUrl, { signal: downloads.signal });
    if (!response.ok) throw new Error("Gespeichertes Projekt konnte nicht geladen werden.");
    return { ...document, content: await response.text() };
  }))).then(documents => active ? sync.hydrate(documents, !opened).then(() => { window.dispatchEvent(new Event("workspace-documents-changed")); }) : undefined).then(async () => { if (active) await sync.flush(); }).catch(() => {
    if (active) toast.error("Cloud nicht erreichbar. Änderungen werden lokal gespeichert.", { id: "workspace-sync" });
  });
  const unsubscribeTheme = useUiStore.subscribe((state, previous) => {
    if (state.theme !== previous.theme) queueMicrotask(() => { if (active) void saveBrowserSettings().catch(() => toast.error("Einstellungen konnten nicht vorgemerkt werden.", { id: "settings-sync" })); });
  });
  const timer = window.setInterval(() => { void flush(); }, SYNC_INTERVAL_MS);
  window.addEventListener("online", flush);
  return () => { downloads.abort(); unsubscribeTheme(); active = false; if (current === sync) current = null; window.clearInterval(timer); window.removeEventListener("online", flush); };
}

export async function saveWorkspaceDocument(key: string, content: string, session = current) {
  if (!session || session !== current) return;
  await session.write(key, content);
  window.dispatchEvent(new Event("workspace-documents-changed"));
}

export async function readWorkspaceDocument(key: string) {
  const sync = current;
  if (!sync) return null;
  const cached = (await sync.read()).find(document => document.key === key);
  if (cached) return cached.content;
  return null;
}

export function workspaceSyncActive() { return current !== null; }

export async function listWorkspaceDocuments() { return await current?.read() ?? []; }

export async function prepareWorkspaceRestore() {
  const session = current;
  if (!session) return;
  let timer: number | undefined;
  if (navigator.onLine) {
    try {
      await Promise.race([hydration, new Promise<void>(resolve => { timer = window.setTimeout(resolve, INITIAL_CLOUD_WAIT_MS); })]);
    } finally { window.clearTimeout(timer); }
  }
  // A slow response must not advance the revision of a project already being edited.
  if (session === current) freezeHydration();
}

export function workspaceSession() { return current; }
