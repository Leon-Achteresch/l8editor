import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAudioClock } from "./audio-clock";
import { createFakeAudio, readNumberedSamples } from "./fake-audio-context";
import type { FakeAudioOptions } from "../types/fake-audio";
import type { AudioClockOptions } from "../types/preview-audio";
import type { PreviewPlan } from "../types/preview";

const SYNC_LIMIT_MS = 10;

beforeEach(() => { vi.useFakeTimers(); vi.advanceTimersByTime(5_000); });
afterEach(() => { vi.useRealTimers(); });

async function setup({ audio = {}, plan = {}, loop = false, read = async (start, frames, rate) => readNumberedSamples(start, frames, rate) }: {
  audio?: FakeAudioOptions; plan?: Partial<PreviewPlan>; loop?: boolean; read?: AudioClockOptions["read"];
} = {}) {
  const fake = createFakeAudio(audio);
  const whole = { start: 0, first: 0, end: 299, step: 1, fps: 30, ...plan };
  const reading = vi.fn(read);
  const onError = vi.fn();
  const clock = createAudioClock({ context: fake.context, frameRate: whole.fps, read: reading, onError,
    settings: { loop, includeAudio: true, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2, plan: whole } });
  const preloading = clock.preload();
  await vi.advanceTimersByTimeAsync(1_000);
  const usable = await preloading;
  const passed = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); return clock.elapsed(performance.now()); };
  const offset = () => {
    const heard = fake.heardMediaMs();
    return heard === null ? null : clock.elapsed(performance.now()) + whole.first * 1000 / whole.fps - heard;
  };
  const worstOffset = async (ms: number, every = 250) => {
    let worst = 0;
    for (let time = 0; time < ms; time += every) {
      await passed(every);
      worst = Math.max(worst, Math.abs(offset() ?? Infinity));
    }
    return worst;
  };
  return { ...fake, fake, clock, usable, passed, offset, worstOffset, reading, onError };
}

const now = () => performance.now();

it.each([-200, 0, 200].flatMap((ppm) => [true, false].map((timestamps) => ({ ppm, timestamps }))))("keeps picture and sound together for ten minutes ($ppm ppm, output timestamps: $timestamps)", async ({ ppm, timestamps }) => {
  const { clock, passed, worstOffset, heard, onError, fake } = await setup({ audio: { ppm, timestamps, jitterMs: 2, sampleRate: 8_000 }, plan: { end: 18_299 } });
  clock.start(now());
  await passed(500);
  expect(await worstOffset(600_000, 997)).toBeLessThan(SYNC_LIMIT_MS);
  expect(heard()).toHaveLength(1);
  expect(fake.live).toBeLessThanOrEqual(4);
  expect(onError).not.toHaveBeenCalled();
}, 30_000);

it.each([24_000 / 1001, 25, 30_000 / 1001, 60_000 / 1001])("joins the pieces sample by sample at 44.1 kHz and %d fps", async (fps) => {
  const end = Math.round(fps * 20.4);
  const { clock, passed, heard } = await setup({ audio: { sampleRate: 44_100 }, plan: { fps, end } });
  clock.start(now());
  await passed(22_000);
  const [piece, ...rest] = heard();
  expect(rest).toEqual([]);
  expect(piece.media).toBe(0);
  expect(piece.to - piece.from).toBe(Math.round((end + 1) * 44_100 / fps));
});

it.each([{ first: 40, end: 89, fps: 30 }, { first: 3, end: 5, fps: 24_000 / 1001 }, { first: 0, end: 0, fps: 60_000 / 1001 }, { first: 7, end: 19, fps: 25, step: 3 }])("loops without a gap or a growing shift %o", async (plan) => {
  const step = plan.step ?? 1;
  const { clock, passed, heard } = await setup({ audio: { sampleRate: 44_100 }, plan, loop: true });
  clock.start(now());
  await passed(30_000);
  const pieces = heard();
  const samples = (frames: number) => frames * 44_100 / plan.fps;
  const passes = [Math.floor((plan.end - plan.first) / step) + 1, Math.floor(plan.end / step) + 1].map((ticks) => samples(ticks * step));
  expect(pieces.length).toBeGreaterThan(8);
  expect(pieces[0].media).toBe(Math.round(samples(plan.first)));
  for (const [index, piece] of pieces.slice(1).entries()) {
    expect(piece.media).toBe(0);
    expect(piece.from).toBe(pieces[index].to);
    expect(Math.abs(piece.from - pieces[0].from - passes[0] - index * passes[1])).toBeLessThanOrEqual(0.5);
  }
});

it("starts inside the range with sound and picture at the same place", async () => {
  const { clock, passed, worstOffset, heard } = await setup({ plan: { first: 123 } });
  clock.start(now());
  expect(clock.elapsed(now())).toBe(0);
  await passed(200);
  expect(await worstOffset(5_000)).toBeLessThan(SYNC_LIMIT_MS);
  expect(heard()[0].media).toBe(123 * 1_600);
});

it.each([20, 40, 250])("continues after buffering at the same media time and repeats no sound with %d ms output latency", async (latencyMs) => {
  const { clock, passed, worstOffset, heard, fake } = await setup({ audio: { latencyMs } });
  clock.start(now());
  for (const [playing, waiting] of [[1_234, 700], [90, 5], [40, 400], [2_000, 0], [1_500, 3_000]]) {
    const before = await passed(playing);
    clock.pause(now());
    expect(clock.elapsed(now())).toBe(before);
    expect(await passed(waiting)).toBe(before);
    clock.resume(now());
    expect(clock.elapsed(now())).toBe(before);
  }
  await passed(500 + latencyMs);
  expect(await worstOffset(1_000)).toBeLessThan(SYNC_LIMIT_MS);
  const pieces = heard();
  expect(pieces.length).toBeGreaterThan(1);
  for (const [index, piece] of pieces.slice(1).entries()) {
    const last = pieces[index];
    expect(piece.from).toBeGreaterThanOrEqual(last.to);
    expect(piece.media).toBe(last.media + last.to - last.from);
  }
  expect(fake.live).toBeLessThanOrEqual(4);
});

it("never lets media time run backwards at start or after a pause", async () => {
  const { clock, passed } = await setup({ audio: { latencyMs: 180 } });
  clock.start(now());
  let last = 0;
  for (let step = 0; step < 200; step++) {
    if (step === 60) clock.pause(now());
    if (step === 80) clock.resume(now());
    const time = await passed(16);
    expect(time).toBeGreaterThanOrEqual(last - 1);
    last = time;
  }
});

it("ends every source and timer when stopped", async () => {
  const { clock, passed, heard, reading } = await setup({ plan: { end: 3_000 } });
  clock.start(now());
  await passed(3_000);
  clock.stop();
  expect(vi.getTimerCount()).toBe(0);
  const [reads, end] = [reading.mock.calls.length, heard().at(-1)?.to];
  await passed(5_000);
  expect(reading).toHaveBeenCalledTimes(reads);
  expect(heard().at(-1)?.to).toBe(end);
  expect(end).toBeLessThan(5 * 48_000);
});

it("stays silent when a piece arrives after stopping", async () => {
  const { clock, passed, heard, reading } = await setup({ read: async (start, frames, rate) => {
    if (start >= 1) await new Promise((resolve) => { setTimeout(resolve, 400); });
    return readNumberedSamples(start, frames, rate);
  } });
  clock.start(now());
  await passed(200);
  clock.stop();
  await passed(3_000);
  expect(reading.mock.calls.length).toBeGreaterThan(1);
  expect(heard().at(-1)?.to).toBeLessThan(2 * 48_000);
});

it("plays a piece that loads too late from the right place", async () => {
  const { clock, passed, offset, heard } = await setup({ read: async (start, frames, rate) => {
    if (start === 2) await new Promise((resolve) => { setTimeout(resolve, 2_530); });
    return readNumberedSamples(start, frames, rate);
  } });
  clock.start(now());
  await passed(2_850);
  expect(Math.abs(offset() ?? Infinity)).toBeLessThan(1);
  await passed(2_000);
  const pieces = heard();
  expect(pieces).toHaveLength(2);
  expect(pieces[1].from - pieces[0].from).toBe(pieces[1].media);
});

it("falls back to the silent clock without an output device and adds the sound once there is one", async () => {
  const { clock, usable, passed, heard, setWake, recover, worstOffset, reading, fake } = await setup({ audio: { wake: "never" }, plan: { end: 3_000 } });
  expect(usable).toBe(true);
  clock.start(now());
  const start = await passed(200);
  expect(await passed(8_000) - start).toBeCloseTo(8_000, 6);
  expect(heard().length).toBeLessThanOrEqual(1);
  expect(reading.mock.calls.length).toBeLessThan(6);
  clock.pause(now());
  const before = clock.elapsed(now());
  await passed(1_000);
  clock.resume(now());
  expect(await passed(1_000) - before).toBeGreaterThan(850);
  setWake("now");
  recover();
  await passed(400);
  expect(await worstOffset(5_000)).toBeLessThan(SYNC_LIMIT_MS);
  expect(fake.live).toBeLessThanOrEqual(4);
});

it.each([{ wake: "never" as const, readMs: 0 }, { wake: "now" as const, readMs: 1_500 }, { wake: "never" as const, readMs: 1_500 }])("starts within the limit when device or sound answers late %o", async ({ wake, readMs }) => {
  const fake = createFakeAudio({ wake });
  const clock = createAudioClock({ context: fake.context, frameRate: 30, onError: vi.fn(),
    read: async (start, frames, rate) => {
      if (readMs > 0) await new Promise((resolve) => { setTimeout(resolve, readMs); });
      return readNumberedSamples(start, frames, rate);
    },
    settings: { loop: false, includeAudio: true, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2, plan: { start: 0, first: 0, end: 99, step: 1, fps: 30 } } });
  const started = now();
  const preloading = clock.preload().then((usable) => ({ usable, waited: now() - started }));
  await vi.advanceTimersByTimeAsync(400);
  expect(await preloading).toEqual({ usable: true, waited: 400 });
  clock.start(now());
  await vi.advanceTimersByTimeAsync(2_500);
  expect(clock.elapsed(now())).toBeGreaterThan(2_300);
  if (wake === "now") expect(Math.abs(clock.elapsed(now()) - (fake.heardMediaMs() ?? Infinity))).toBeLessThan(SYNC_LIMIT_MS);
});

it.each([
  { state: "suspended" as const, gap: 4_000, timestamps: true }, { state: "running" as const, gap: 4_000, timestamps: true },
  { state: "suspended" as const, gap: 300, timestamps: false }, { state: "running" as const, gap: 1_000, timestamps: false },
  { state: "suspended" as const, gap: 60, timestamps: true },
])("keeps the picture moving through an interruption and rejoins the sound %o", async ({ state, gap, timestamps }) => {
  const { clock, passed, halt, recover, setWake, worstOffset, heard } = await setup({ audio: { timestamps }, plan: { end: 3_000 } });
  clock.start(now());
  await passed(3_000);
  setWake("never");
  halt(state);
  let last = clock.elapsed(now());
  for (let step = 0; step < (gap + 3_000) / 20; step++) {
    if (step === gap / 20) recover();
    const time = await passed(20);
    expect(time - last).toBeGreaterThan(gap < 100 ? 0 : 10);
    expect(time - last).toBeLessThan(35);
    last = time;
  }
  expect(await worstOffset(3_000)).toBeLessThan(SYNC_LIMIT_MS);
  const pieces = heard();
  for (const [index, piece] of pieces.slice(1).entries()) expect(piece.from).toBeGreaterThanOrEqual(pieces[index].to);
});

it("wakes an interrupted context on its own", async () => {
  const { clock, passed, halt, worstOffset } = await setup({ plan: { end: 3_000 } });
  clock.start(now());
  await passed(1_000);
  halt();
  await passed(400);
  expect(await worstOffset(2_000)).toBeLessThan(SYNC_LIMIT_MS);
});

it("follows a change of the output latency without freezing the picture", async () => {
  const { clock, passed, setLatency, worstOffset } = await setup({ plan: { end: 3_000 } });
  clock.start(now());
  const before = await passed(2_000);
  setLatency(280);
  expect(await passed(1_000) - before).toBeGreaterThan(900);
  expect(await worstOffset(3_000)).toBeLessThan(SYNC_LIMIT_MS);
});

it.each([true, false])("plays sound that starts late in the range (silence sent as samples: %s)", async (sent) => {
  const { clock, usable, passed, heard, worstOffset } = await setup({ plan: { end: 599 }, read: async (start, frames, rate) => {
    if (start >= 5) return readNumberedSamples(start, frames, rate);
    if (sent) return new ArrayBuffer(frames * 8);
    return start + frames / rate > 5 ? readNumberedSamples(start, frames, rate) : new ArrayBuffer(0);
  } });
  expect(usable).toBe(true);
  clock.start(now());
  await passed(5_400);
  expect(await worstOffset(3_000)).toBeLessThan(SYNC_LIMIT_MS);
  expect(heard().at(-1)?.media).toBe(5 * 48_000);
});

it("uses the silent clock for a comp without any sound after a few cheap requests", async () => {
  const { usable, reading, fake } = await setup({ plan: { end: 35_999, fps: 60 }, read: async () => new ArrayBuffer(0) });
  expect(usable).toBe(false);
  expect(reading.mock.calls.length).toBeLessThanOrEqual(11);
  expect(fake.resumes).toBe(0);
});

it("holds at most ninety seconds of sound and reuses it in shorter loops", async () => {
  const short = await setup({ loop: true, plan: { end: 299 } });
  short.clock.start(now());
  await short.passed(60_000);
  expect(short.reading.mock.calls.length).toBeLessThanOrEqual(11);
  short.clock.stop();
  const long = await setup({ loop: true, plan: { end: 1_799 }, audio: { sampleRate: 96_000 } });
  long.clock.start(now());
  await long.passed(122_000);
  expect(long.reading.mock.calls.length).toBeGreaterThanOrEqual(120);
  expect(long.fake.live).toBeLessThanOrEqual(4);
}, 30_000);

it("reports a failed read once playback needs it", async () => {
  const { clock, passed, onError } = await setup({ read: async (start, frames, rate) => {
    if (start >= 1) throw new Error("Ton fehlt");
    return readNumberedSamples(start, frames, rate);
  } });
  clock.start(now());
  await passed(500);
  expect(onError.mock.calls[0][0].message).toBe("Ton fehlt");
});
