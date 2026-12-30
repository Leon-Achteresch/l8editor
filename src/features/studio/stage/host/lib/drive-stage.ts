import type { StageJob } from "../../types/stage-messages";
import type { StageBackend, StageSize, StageTalk } from "../types/stage-host";
import { StageFailure } from "./stage-failure";
import { StageStopped } from "./stage-stopped";

const BYTES_PER_PIXEL = 4;
const LAYOUT_SECONDS = 0.25;
const PREVIEW_SIDE = 960;
const WRONG_SIZE = "Die Szene hat ein Bild in der falschen Größe geliefert.";

export function previewSize({ kind, width, height }: Pick<StageJob, "kind" | "width" | "height">): StageSize | null {
  const scale = PREVIEW_SIDE / Math.max(width, height);
  if (kind !== "preview" || scale >= 1) return null;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function driveStage(job: StageJob, talk: StageTalk, backend: StageBackend): Promise<void> {
  const { frames, hasSound } = await talk.start(job);
  const indexes = job.indexes ?? Array.from({ length: frames }, (_, index) => index);
  const size = previewSize(job);
  const { width, height } = size ?? job;
  const layoutEvery = job.kind === "preview" ? 1 : Math.max(1, Math.round(job.fps * LAYOUT_SECONDS));
  const wantsLayout = (index: number) => index % layoutEvery === 0;
  const request = (index: number | undefined) => {
    if (index === undefined) return;
    talk.requestFrame(index, size);
    if (wantsLayout(index)) talk.requestLayout(index);
  };

  if (job.kind === "render" && hasSound) {
    const samples = await talk.sound();
    if (samples) await talk.guard(backend.sound(job.id, samples));
  }
  request(indexes[0]);
  for (const [position, index] of indexes.entries()) {
    request(indexes[position + 1]);
    const frame = await talk.frame(index);
    if (frame.width !== width || frame.height !== height || frame.pixels.byteLength !== width * height * BYTES_PER_PIXEL) throw new StageFailure(WRONG_SIZE);
    if (!await talk.guard(backend.frame(job.id, frame))) throw new StageStopped();
    if (wantsLayout(index)) await talk.guard(backend.layout(job.id, index, await talk.layout(index)));
  }
}
