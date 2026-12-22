import { invoke } from "@tauri-apps/api/core";
import type { WebViewMessenger } from "../types/shared-frames";

const ARRIVAL_TIMEOUT_MS = 2_000;

let current: { bytes: number; memory: ArrayBuffer } | null = null;
let opening: Promise<ArrayBuffer | null> = Promise.resolve(null);

function messenger(): WebViewMessenger | undefined {
  return (window as { chrome?: { webview?: WebViewMessenger } }).chrome?.webview;
}

async function open(webview: WebViewMessenger, bytes: number): Promise<ArrayBuffer | null> {
  if (current && current.bytes >= bytes) return current.memory;
  if (current) webview.releaseBuffer?.(current.memory);
  current = null;
  let received = (_memory: ArrayBuffer | null) => {};
  const arrival = new Promise<ArrayBuffer | null>((resolve) => { received = resolve; });
  const listen = (event: Event & { getBuffer?: () => ArrayBuffer }) => { received(event.getBuffer?.() ?? null); };
  webview.addEventListener("sharedbufferreceived", listen);
  const timeout = setTimeout(() => received(null), ARRIVAL_TIMEOUT_MS);
  try {
    if (!await invoke<boolean>("l8engine_preview_share", { bytes })) return null;
    const memory = await arrival;
    if (!memory || memory.byteLength < bytes) return null;
    current = { bytes: memory.byteLength, memory };
    return memory;
  } catch (cause) {
    console.error("Gemeinsamer Vorschauspeicher ist nicht verfügbar.", cause);
    return null;
  } finally {
    clearTimeout(timeout);
    webview.removeEventListener("sharedbufferreceived", listen);
  }
}

export function openSharedFrames(bytes: number): Promise<ArrayBuffer | null> {
  const webview = messenger();
  if (!webview?.releaseBuffer) return Promise.resolve(null);
  opening = opening.then(() => open(webview, bytes));
  return opening;
}
