import { audioChunks } from "./audio-chunks";
import type { AudioChunk, AudioClock, AudioClockOptions } from "../types/preview-audio";

const START_LEAD_SECONDS = 0.06;
const AHEAD_SECONDS = 2.5;
const PUMP_MS = 250;
const CACHED_CHUNKS = 90;
const DRIFT_SHARE = 0.1;
const JUMP_MS = 80;

export function createAudioClock({ context, settings, frameRate, read, onError }: AudioClockOptions): AudioClock {
  const cache = new Map<number, Promise<AudioBuffer | null>>();
  const sources = new Set<AudioBufferSourceNode>();
  let chunks = audioChunks(settings, frameRate);
  let upcoming: AudioChunk | undefined;
  let base = 0;
  let origin = 0;
  let paused: number | null = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let generation = 0;

  const load = (chunk: AudioChunk) => {
    const known = cache.get(chunk.media);
    if (known) return known;
    const frames = Math.max(1, Math.round(chunk.seconds * context.sampleRate));
    const loading = read(chunk.media, frames, context.sampleRate).then((bytes) => {
      if (bytes.byteLength === 0) return null;
      const samples = new Float32Array(bytes);
      const buffer = context.createBuffer(2, frames, context.sampleRate);
      for (const channel of [0, 1]) {
        const target = buffer.getChannelData(channel);
        for (let index = 0; index < frames; index++) target[index] = samples[index * 2 + channel];
      }
      return buffer;
    });
    cache.set(chunk.media, loading);
    if (cache.size > CACHED_CHUNKS) cache.delete(cache.keys().next().value ?? chunk.media);
    return loading;
  };

  const next = () => upcoming ??= chunks.next().value ?? undefined;
  const heardAt = (contextTime: number, now: number) => {
    const output = context.getOutputTimestamp();
    if (output.performanceTime && output.contextTime !== undefined) return output.performanceTime + (contextTime - output.contextTime) * 1000;
    return now + (contextTime - context.currentTime + context.outputLatency) * 1000;
  };

  const schedule = (chunk: AudioChunk, run: number) => {
    void load(chunk).then((buffer) => {
      if (!buffer || run !== generation) return;
      const late = Math.max(0, context.currentTime - (base + chunk.position));
      if (late >= buffer.duration) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => { sources.delete(source); };
      sources.add(source);
      source.start(Math.max(context.currentTime, base + chunk.position), late);
    }).catch((error: unknown) => { if (run === generation) onError(error); });
  };

  const pump = () => {
    const now = performance.now();
    const target = heardAt(base, now);
    origin += Math.abs(target - origin) > JUMP_MS ? target - origin : (target - origin) * DRIFT_SHARE;
    for (let chunk = next(); chunk && base + chunk.position < context.currentTime + AHEAD_SECONDS; chunk = next()) {
      schedule(chunk, generation);
      upcoming = undefined;
    }
  };

  const silence = () => {
    generation++;
    clearInterval(timer);
    for (const source of sources) source.stop();
    sources.clear();
  };

  const run = (elapsed: number, now: number) => {
    silence();
    chunks = audioChunks(settings, frameRate);
    upcoming = undefined;
    base = context.currentTime + START_LEAD_SECONDS - elapsed / 1000;
    for (let chunk = next(); chunk && chunk.position + chunk.seconds <= elapsed / 1000; chunk = next()) upcoming = undefined;
    paused = null;
    origin = heardAt(base, now);
    pump();
    timer = setInterval(pump, PUMP_MS);
  };
  const elapsed = (now: number) => paused ?? Math.max(0, now - origin);

  return {
    async preload() {
      const first = audioChunks(settings, frameRate).next().value;
      if (!first || !await load(first)) return false;
      await context.resume();
      return context.state === "running";
    },
    start: (now) => { run(0, now); },
    elapsed,
    pause(now) { paused = elapsed(now); silence(); },
    resume(now) { if (paused !== null) run(paused, now); },
    stop() { paused ??= 0; silence(); },
  };
}
