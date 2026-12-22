import { audioChunks } from "./audio-chunks";
import type { AudioChunk, AudioClock, AudioClockOptions } from "../types/preview-audio";

const START_LEAD_SECONDS = 0.06;
const CUT_LEAD_SECONDS = 0.02;
const AHEAD_SECONDS = 2.5;
const PUMP_MS = 100;
const CACHED_SAMPLES = 90 * 48_000;
const DRIFT_SHARE = 0.1;
const JUMP_MS = 80;
const STALE_TIMESTAMP_MS = 500;
const PRELOAD_LIMIT_MS = 400;
const PROBE_SECONDS = 60;
const PROBE_RATE = 8_000;

export function createAudioClock({ context, settings, frameRate, read, onError }: AudioClockOptions): AudioClock {
  const { sampleRate } = context;
  const cache = new Map<string, Promise<AudioBuffer | null>>();
  const sources = new Set<AudioBufferSourceNode>();
  let chunks = audioChunks(settings, frameRate, sampleRate);
  let upcoming: AudioChunk | undefined;
  let base = 0;
  let audibleFrom = 0;
  let origin = 0;
  let earliest = 0;
  let paused: number | null = 0;
  let observedTime = 0;
  let observations = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let generation = 0;
  let waking: Promise<void> | undefined;

  const contextSample = () => Math.ceil(context.currentTime * sampleRate);
  const toSamples = (ms: number) => Math.round(ms * sampleRate / 1000);

  const load = (chunk: AudioChunk) => {
    const key = `${chunk.media}:${chunk.frames}`;
    const known = cache.get(key);
    if (known) return known;
    const loading = read(chunk.media / sampleRate, chunk.frames, sampleRate).then((bytes) => {
      if (bytes.byteLength === 0) return null;
      const samples = new Float32Array(bytes);
      const buffer = context.createBuffer(2, chunk.frames, sampleRate);
      for (const channel of [0, 1]) {
        const target = buffer.getChannelData(channel);
        for (let index = 0; index < chunk.frames; index++) target[index] = samples[index * 2 + channel];
      }
      return buffer;
    });
    cache.set(key, loading);
    if (cache.size * sampleRate > CACHED_SAMPLES) cache.delete(cache.keys().next().value ?? key);
    return loading;
  };

  const hasSound = async () => {
    const end = (settings.plan.end + settings.plan.step) / frameRate;
    for (let at = (settings.loop ? settings.plan.start : settings.plan.first) / frameRate; at < end; at += PROBE_SECONDS) {
      const bytes = await read(at, PROBE_SECONDS * PROBE_RATE, PROBE_RATE);
      if (bytes.byteLength > 0) return true;
    }
    return false;
  };

  const wake = () => waking ??= context.resume().then(
    () => { waking = undefined; },
    (cause: unknown) => { console.error("Audioausgabe konnte nicht gestartet werden.", cause); },
  );

  const prepare = async () => {
    const first = audioChunks(settings, frameRate, sampleRate).next().value;
    if (!first || (!await load(first) && !await hasSound())) return false;
    if (context.state !== "running") await wake();
    return true;
  };

  const next = () => upcoming ??= chunks.next().value ?? undefined;
  const heardAt = (contextTime: number) => {
    const now = performance.now();
    const output = context.getOutputTimestamp();
    if (output.performanceTime && output.contextTime !== undefined && now - output.performanceTime < STALE_TIMESTAMP_MS) {
      return output.performanceTime + (contextTime - output.contextTime) * 1000;
    }
    return now + (contextTime - context.currentTime + (context.outputLatency || context.baseLatency || 0)) * 1000;
  };

  const schedule = (chunk: AudioChunk, run: number) => {
    void load(chunk).then((buffer) => {
      if (!buffer || run !== generation) return;
      const from = Math.max(chunk.position, audibleFrom, contextSample() + toSamples(CUT_LEAD_SECONDS * 1000) - base);
      const skipped = from - chunk.position;
      if (skipped >= chunk.frames) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => { sources.delete(source); };
      sources.add(source);
      source.start((base + from) / sampleRate, skipped / sampleRate);
    }).catch((error: unknown) => { if (run === generation) onError(error); });
  };

  const fill = () => {
    const played = contextSample() - base;
    for (let chunk = next(); chunk && chunk.position < played + AHEAD_SECONDS * sampleRate; chunk = next()) {
      if (chunk.position + chunk.frames > Math.max(audibleFrom, played)) schedule(chunk, generation);
      upcoming = undefined;
    }
  };

  const silence = (contextTime = 0) => {
    generation++;
    for (const source of sources) source.stop(contextTime);
    sources.clear();
  };

  const rejoin = () => {
    silence();
    chunks = audioChunks(settings, frameRate, sampleRate);
    upcoming = undefined;
    base = toSamples(origin - heardAt(0));
    audibleFrom = 0;
  };

  const follow = () => {
    if (context.currentTime === observedTime) return;
    observedTime = context.currentTime;
    const error = heardAt(base / sampleRate) - origin;
    if (Math.abs(error) > JUMP_MS) rejoin();
    else origin += error * Math.max(DRIFT_SHARE, 1 / ++observations);
  };

  const pump = () => {
    if (context.state !== "running") void wake();
    follow();
    fill();
  };

  const run = (elapsed: number) => {
    silence();
    clearInterval(timer);
    chunks = audioChunks(settings, frameRate, sampleRate);
    upcoming = undefined;
    base = contextSample() + toSamples(START_LEAD_SECONDS * 1000 - elapsed);
    audibleFrom = Math.max(audibleFrom, toSamples(elapsed));
    origin = heardAt(base / sampleRate);
    earliest = elapsed;
    observedTime = context.currentTime;
    observations = 1;
    paused = null;
    fill();
    timer = setInterval(pump, PUMP_MS);
  };
  const elapsed = (now: number) => paused ?? Math.max(earliest, now - origin);

  return {
    preload: () => Promise.race([prepare(), new Promise<boolean>((resolve) => { setTimeout(resolve, PRELOAD_LIMIT_MS, true); })]),
    start() { audibleFrom = 0; run(0); },
    elapsed,
    pause(now) {
      if (paused !== null) return;
      paused = elapsed(now);
      const cut = contextSample() + toSamples(CUT_LEAD_SECONDS * 1000);
      audibleFrom = Math.max(audibleFrom, cut - base);
      clearInterval(timer);
      silence(cut / sampleRate);
    },
    resume() { if (paused !== null) run(paused); },
    stop() {
      paused ??= 0;
      clearInterval(timer);
      silence();
    },
  };
}
