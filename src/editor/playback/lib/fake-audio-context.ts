import type { FakeAudioOptions, FakeSource, HeardPiece } from "../types/fake-audio";

const INDEX_SPLIT = 2 ** 20;

export function readNumberedSamples(start: number, frames: number, rate: number): ArrayBuffer {
  const samples = new Float32Array(frames * 2);
  const first = Math.round(start * rate);
  for (let index = 0; index < frames; index++) {
    samples[index * 2] = (first + index) % INDEX_SPLIT;
    samples[index * 2 + 1] = Math.floor((first + index) / INDEX_SPLIT);
  }
  return samples.buffer;
}

function mediaSample(buffer: AudioBuffer, index: number) {
  return buffer.getChannelData(0)[index] + buffer.getChannelData(1)[index] * INDEX_SPLIT;
}

export function createFakeAudio({ sampleRate = 48_000, ppm = 0, latencyMs = 40, burstMs = 10, jitterMs = 0, timestamps = true, wake = "now" }: FakeAudioOptions = {}) {
  const created: FakeSource[] = [];
  const speed = 1 + ppm / 1e6;
  const live = new Map<FakeSource, () => void>();
  let state: AudioContextState = "suspended";
  let moving = false;
  let latency = latencyMs;
  let anchorNow = performance.now();
  let anchorPlayed = 0;
  let anchorDevice = 0;
  let resumes = 0;

  const played = (now = performance.now()) => anchorPlayed + (moving ? (now - anchorNow) * speed : 0);
  const rendered = () => Math.floor(played() / burstMs) * burstMs / 1000;
  const renderHead = () => rendered() + burstMs / 1000;
  const change = (next: AudioContextState, moves: boolean) => {
    anchorPlayed = played();
    anchorNow = performance.now();
    state = next;
    moving = moves;
  };
  const startAt = (source: FakeSource) => Math.round(source.start * sampleRate * 1000) / 1000;
  const endAt = (source: FakeSource) => Math.min(startAt(source) + (source.buffer?.length ?? 0) - Math.round(source.offset * sampleRate * 1000) / 1000, Math.round(source.stop * sampleRate));

  const context = {
    sampleRate,
    destination: {},
    baseLatency: 0.01,
    get state() { return state; },
    get currentTime() {
      const time = rendered();
      for (const [source, ended] of live) {
        if (endAt(source) > time * sampleRate) continue;
        live.delete(source);
        ended();
      }
      return time;
    },
    get outputLatency() { return latency / 1000; },
    getOutputTimestamp() {
      if (!timestamps || resumes === 0) return { contextTime: 0, performanceTime: 0 };
      const burst = rendered();
      if (moving) anchorDevice = anchorNow + (burst * 1000 - anchorPlayed) / speed;
      return { contextTime: Math.max(0, burst - latency / 1000), performanceTime: anchorDevice + Math.sin(burst * 997) * jitterMs };
    },
    resume() {
      const answer = wake;
      if (answer === "never") return new Promise<void>(() => {});
      return new Promise<void>((resolve) => {
        const run = () => { if (!moving) change("running", true); resumes++; resolve(); };
        if (answer === "now") run();
        else setTimeout(run, answer);
      });
    },
    createBuffer(channels: number, length: number, rate: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate: rate, duration: length / rate, getChannelData: (channel: number) => data[channel] };
    },
    createBufferSource() {
      const source: FakeSource = { buffer: null, start: Infinity, offset: 0, stop: Infinity };
      let ended = () => {};
      return {
        set buffer(buffer: AudioBuffer) { source.buffer = buffer; },
        set onended(callback: () => void) { ended = callback; },
        connect() {},
        start(when: number, offset = 0) {
          source.start = Math.max(when, renderHead());
          source.offset = offset;
          created.push(source);
          live.set(source, () => { ended(); });
        },
        stop(when = 0) { source.stop = Math.min(source.stop, Math.max(when, renderHead())); },
      };
    },
  };

  const heard = (): HeardPiece[] => {
    const pieces: HeardPiece[] = [];
    for (const source of [...created].sort((left, right) => left.start - right.start)) {
      const [from, to] = [startAt(source), endAt(source)];
      if (!source.buffer || to <= from) continue;
      const media = mediaSample(source.buffer, Math.round(source.offset * sampleRate));
      const last = pieces.at(-1);
      if (last && last.to === from && last.media + last.to - last.from === media) last.to = to;
      else pieces.push({ from, to, media });
    }
    return pieces;
  };

  return {
    context: context as unknown as AudioContext,
    created,
    heard,
    get resumes() { return resumes; },
    get live() { return live.size; },
    halt(next: AudioContextState = "suspended") { change(next, false); },
    recover() { change("running", true); },
    setLatency(ms: number) { latency = ms; },
    setWake(next: "now" | "never" | number) { wake = next; },
    heardMediaMs(now = performance.now()) {
      const sample = (played(now) - latency) * sampleRate / 1000;
      const piece = heard().find(({ from, to }) => from <= sample && sample < to);
      return piece ? (piece.media + sample - piece.from) * 1000 / sampleRate : null;
    },
  };
}
