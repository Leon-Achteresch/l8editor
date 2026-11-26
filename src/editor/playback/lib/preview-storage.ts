import { Channel, invoke } from "@tauri-apps/api/core";
import { cachePreviewFrame } from "./preview-frame";
import { PREVIEW_BLOCK_FRAMES, PREVIEW_RESIDENT_BLOCKS } from "./preview-limits";
import { parsePreviewBlock } from "./preview-packet";
import type { PreviewBufferFrame } from "../types/preview";
import type { PreviewStorage, PreviewStorageOptions } from "../types/preview-storage";

const STARTUP_FRAMES = 4;

async function readBlock(id: string, block: number): Promise<unknown> {
  let receive = (_data: unknown) => {};
  const data = new Promise<unknown>((resolve) => { receive = resolve; });
  const onBlock = new Channel<unknown>((bytes) => receive(bytes));
  // A Channel keeps large responses binary on every desktop platform.
  const [, bytes] = await Promise.all([invoke("l8engine_preview_read_block", { id, block, onBlock }), data]);
  return bytes;
}

export function createPreviewStorage({ id, frames: indices, firstFrame, width, height }: PreviewStorageOptions): PreviewStorage {
  const first = indices.indexOf(firstFrame);
  if (first < 0) throw new Error("Vorschaustart fehlt im Bereich.");
  const ordered = [...indices.slice(first), ...indices.slice(0, first)];
  const positions = new Map(ordered.map((frame, index) => [frame, index]));
  const frames = new Map<number, PreviewBufferFrame>();
  const available = new Set<number>();
  const resident = new Map<number, number[]>();
  const loading = new Map<number, Promise<void>>();
  const listeners = new Set<() => void>();
  let wanted = 0;
  let disposed = false;
  let failure: unknown;
  const notify = () => { for (const listener of [...listeners]) listener(); };
  const blockAt = (frame: number) => {
    const position = positions.get(frame);
    if (position === undefined) throw new Error(`Vorschaubild ${frame} fehlt.`);
    return Math.floor(position / PREVIEW_BLOCK_FRAMES);
  };

  const needsBlock = (block: number) => block === wanted || block === wanted + 1;

  function trim() {
    for (const block of [...resident.keys()]) {
      if (needsBlock(block)) continue;
      const removed = resident.get(block);
      resident.delete(block);
      for (const frame of removed ?? []) frames.delete(frame);
    }
    // Initial packets live outside a loaded block until its first read completes.
    if (wanted !== 0 && !resident.has(0)) {
      for (const frame of ordered.slice(0, STARTUP_FRAMES)) frames.delete(frame);
    }
  }

  function pump() {
    if (disposed || failure !== undefined) return;
    for (const block of [wanted, wanted + 1]) {
      if (loading.size >= PREVIEW_RESIDENT_BLOCKS) break;
      if (!available.has(block) || resident.has(block) || loading.has(block)) continue;
      const task = readBlock(id, block).then((data) => {
        if (disposed || !needsBlock(block)) return;
        const packets = parsePreviewBlock(data);
        const expected = ordered.slice(block * PREVIEW_BLOCK_FRAMES, (block + 1) * PREVIEW_BLOCK_FRAMES);
        if (packets.length !== expected.length || packets.some((packet, index) => packet.frame !== expected[index])) {
          throw new Error("Unvollständiger Vorschau-Cacheblock.");
        }
        const local = new Set<number>();
        for (const packet of packets) {
          if ("sourceFrame" in packet && !local.has(packet.sourceFrame)) throw new Error("Ungültige Vorschauverknüpfung im Cacheblock.");
          cachePreviewFrame(frames, packet, width, height);
          local.add(packet.frame);
        }
        resident.set(block, expected);
        trim();
      }).catch((cause: unknown) => {
        if (!disposed && needsBlock(block)) failure = cause ?? new Error("Vorschau-Cacheblock konnte nicht gelesen werden.");
      }).finally(() => {
        loading.delete(block);
        notify();
        pump();
      });
      loading.set(block, task);
    }
  }

  const preload = (frame: number) => {
    if (disposed) return;
    wanted = blockAt(frame);
    trim();
    pump();
  };

  return {
    frames,
    get error() { return failure; },
    receive(pixels) {
      const position = positions.get(pixels.frame);
      if (position === undefined || position >= STARTUP_FRAMES) throw new Error("Unerwartetes Startbild der Vorschau.");
      cachePreviewFrame(frames, pixels, width, height);
      notify();
    },
    mark(packet) {
      const block = blockAt(packet.frame);
      const last = Math.min((block + 1) * PREVIEW_BLOCK_FRAMES, ordered.length) - 1;
      if (packet.block !== block || packet.sealed !== (ordered[last] === packet.frame)) throw new Error("Ungültiger Vorschaufortschritt.");
      if (packet.sealed) available.add(block);
      pump();
      notify();
    },
    preload,
    waitForFrame(frame, signal) {
      signal.throwIfAborted();
      preload(frame);
      return new Promise<void>((resolve, reject) => {
        const cleanup = () => { listeners.delete(check); signal.removeEventListener("abort", check); };
        const check = () => {
          if (signal.aborted || disposed || failure !== undefined) {
            cleanup();
            reject(signal.aborted ? signal.reason : failure ?? new DOMException("Vorschau beendet", "AbortError"));
          } else if (frames.has(frame)) { cleanup(); resolve(); }
        };
        listeners.add(check);
        signal.addEventListener("abort", check, { once: true });
        check();
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      frames.clear();
      resident.clear();
      notify();
      void invoke("l8engine_preview_release", { id }).catch((cause: unknown) => {
        console.error("Vorschaucache konnte nicht freigegeben werden.", cause);
      });
    },
  };
}
