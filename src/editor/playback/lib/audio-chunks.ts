import type { PreviewSettings } from "../types/preview";
import type { AudioChunk } from "../types/preview-audio";

export function* audioChunks({ plan, loop }: Pick<PreviewSettings, "loop" | "plan">, frameRate: number, sampleRate: number): Generator<AudioChunk> {
  const samples = (frames: number) => Math.round(frames * sampleRate / frameRate);
  let played = 0;
  let from = plan.first;
  do {
    const start = samples(played);
    played += (Math.floor((plan.end - from) / plan.step) + 1) * plan.step;
    const end = samples(played);
    for (let position = start; position < end; position += sampleRate) {
      yield { position, media: samples(from) + position - start, frames: Math.min(sampleRate, end - position) };
    }
    from = plan.start;
  } while (loop);
}
