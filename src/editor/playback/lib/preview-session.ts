import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { previewFrames, previewSize } from "./preview-plan";
import { createRenderRate } from "./render-rate";
import type { PreviewSettings } from "../types/preview";
import type { PreviewSession, PreviewSessionOptions, PreviewTarget } from "../types/preview-session";

const frameIndex = z.number().int().nonnegative();
const rangesSchema = z.array(z.tuple([frameIndex, frameIndex]));
const startSchema = z.object({ width: z.number().int().positive(), height: z.number().int().positive(), workers: z.number().int().positive(), cached: rangesSchema });
const progressSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("frames"), frames: z.array(frameIndex) }),
  z.object({ kind: z.literal("dropped"), frames: z.array(frameIndex) }),
  z.object({ kind: z.literal("finished"), complete: z.boolean() }),
  z.object({ kind: z.literal("failed"), error: z.string() }),
]);
const bytesSchema = z.instanceof(ArrayBuffer);

function requestFor({ comp, frameRate, width, height }: PreviewTarget, settings: PreviewSettings, id: string) {
  const size = previewSize(width, height, settings);
  return { id, comp, frames: previewFrames(settings), frameRate, maxSide: Math.max(size.width, size.height), firstFrame: settings.plan.first };
}

export async function cachedPreviewRanges(target: PreviewTarget, settings: PreviewSettings) {
  const request = requestFor(target, settings, crypto.randomUUID());
  return rangesSchema.parse(await invoke<unknown>("l8engine_preview_cached", { request }));
}

export async function openPreviewSession({ settings, signal, onProgress, onFailed, ...target }: PreviewSessionOptions): Promise<PreviewSession> {
  signal.throwIfAborted();
  if (!isTauri()) throw new Error("Die L8 Engine läuft in der Desktop-App. Starte sie mit bun run tauri dev.");
  const id = crypto.randomUUID();
  const ready = new Set<number>();
  const rate = createRenderRate();
  let state: "running" | "finished" | "truncated" = "running";
  signal.addEventListener("abort", () => {
    void invoke("l8engine_preview_cancel", { id }).catch((cause: unknown) => {
      console.error("Vorschauauftrag konnte nicht abgebrochen werden.", cause);
    });
  }, { once: true });
  const channel = new Channel<unknown>((message) => {
    if (signal.aborted) return;
    const progress = progressSchema.safeParse(message);
    if (!progress.success) { onFailed(new Error("Ungültiger Vorschaufortschritt.")); return; }
    if (progress.data.kind === "failed") { onFailed(new Error(progress.data.error)); return; }
    if (progress.data.kind === "finished") state = progress.data.complete ? "finished" : "truncated";
    else if (progress.data.kind === "dropped") for (const frame of progress.data.frames) ready.delete(frame);
    else {
      for (const frame of progress.data.frames) ready.add(frame);
      rate.add(progress.data.frames.length, performance.now());
    }
    onProgress();
  });
  const start = startSchema.parse(await invoke<unknown>("l8engine_preview", { request: requestFor(target, settings, id), onProgress: channel }));
  signal.throwIfAborted();
  rate.begin(start.workers, performance.now());
  for (const [from, to] of start.cached) for (let frame = from; frame <= to; frame++) ready.add(frame);
  return {
    width: start.width, height: start.height, workers: start.workers, ready, rate,
    get finished() { return state !== "running"; },
    get truncated() { return state === "truncated"; },
    readFrame: async (frame, offset) => {
      const bytes = bytesSchema.parse(await invoke<unknown>("l8engine_preview_frame", { id, frame, offset }));
      return offset === null ? bytes : null;
    },
    readAudio: async (from, frames, sampleRate) => bytesSchema.parse(await invoke<unknown>("l8engine_preview_audio", { id, start: from, frames, rate: sampleRate })),
  };
}
