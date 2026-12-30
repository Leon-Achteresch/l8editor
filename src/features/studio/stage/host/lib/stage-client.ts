import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { StageBackend } from "../types/stage-host";
import { stageJobSchema } from "./stage-schemas";

const goSchema = z.object({ go: z.boolean() });

export const stageClient: StageBackend = {
  job: async (id) => stageJobSchema.parse(await invoke("studio_stage_job", { id })),
  frame: async (id, { index, width, height, pixels }) => goSchema.parse(await invoke("studio_stage_frame", pixels, {
    headers: { "x-stage-job": id, "x-stage-index": String(index), "x-stage-width": String(width), "x-stage-height": String(height) },
  })).go,
  layout: async (id, index, objects) => { await invoke("studio_stage_layout", { id, index, objects }); },
  sound: async (id, samples) => { await invoke("studio_stage_sound", new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), { headers: { "x-stage-job": id } }); },
  done: async (id, { error, log }) => { await invoke("studio_stage_done", { id, error: error ?? null, log }); },
};
