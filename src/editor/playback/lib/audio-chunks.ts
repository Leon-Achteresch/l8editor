import type { PreviewSettings } from "../types/preview";
import type { AudioChunk } from "../types/preview-audio";

const CHUNK_SECONDS = 1;

export function* audioChunks({ plan, loop }: PreviewSettings, frameRate: number): Generator<AudioChunk> {
  let position = 0;
  let from = plan.first;
  do {
    const seconds = (Math.floor((plan.end - from) / plan.step) + 1) * plan.step / frameRate;
    for (let done = 0; seconds - done > 1e-9; done += CHUNK_SECONDS) {
      const length = Math.min(CHUNK_SECONDS, seconds - done);
      yield { position: position + done, media: from / frameRate + done, seconds: length };
    }
    position += seconds;
    from = plan.start;
  } while (loop);
}
