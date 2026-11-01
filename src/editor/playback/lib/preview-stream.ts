import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { parsePreviewPackets } from "./preview-packet";
import type { PreviewStreamOptions } from "../types/preview-stream";

export async function streamPreview({ requestId, comp, frames, frameRate, maxSide, firstFrame, signal, onFrame }: PreviewStreamOptions): Promise<void> {
  signal.throwIfAborted();
  if (!isTauri()) throw new Error("Die L8 Engine läuft in der Desktop-App. Starte sie mit bun run tauri dev.");
  const id = requestId ?? crypto.randomUUID();
  const pending = new Set(frames);
  let decoding = Promise.resolve();
  let decoded = 0;
  let failed = false;
  let finish = () => {};
  let fail = (_error: unknown) => {};
  const received = new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; });
  const cancel = () => {
    void invoke("l8engine_preview_cancel", { id }).catch((cause: unknown) => {
      console.error("Vorschauauftrag konnte nicht abgebrochen werden.", cause);
    });
  };
  const abort = () => { failed = true; fail(signal.reason); cancel(); };
  const channel = new Channel<unknown>((packet) => {
    if (failed || signal.aborted) return;
    try {
      for (const pixels of parsePreviewPackets(packet)) {
        if (!pending.delete(pixels.frame)) throw new Error("Unerwartetes Vorschaubild.");
        decoding = decoding.then(async () => {
          if (failed) return;
          signal.throwIfAborted();
          await onFrame(pixels);
        });
        void decoding.then(() => { if (++decoded === frames.length) finish(); }).catch((cause: unknown) => {
          failed = true;
          fail(cause);
        });
      }
    } catch (cause) {
      failed = true;
      fail(cause);
    }
  });
  signal.addEventListener("abort", abort, { once: true });
  try {
    await Promise.all([
      invoke("l8engine_preview", { request: { id, comp, frames, frameRate, maxSide,
        ...(firstFrame === undefined ? {} : { firstFrame }) }, onFrame: channel }),
      received,
    ]);
  } catch (cause) {
    failed = true;
    cancel();
    throw cause;
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
