import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepAwake } from "./keep-awake";

const platform = vi.hoisted(() => ({ mac: true }));
vi.mock("@/features/shell/lib/window-platform", () => ({ isMacApp: () => platform.mac }));

const made: FakeContext[] = [];

class FakeContext {
  destination = {};
  gain = { gain: { value: 1 }, connect: vi.fn() };
  tone = { frequency: { value: 440 }, connect: vi.fn(() => this.gain), start: vi.fn() };
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());
  constructor() { made.push(this); }
  createOscillator() { return this.tone; }
  createGain() { return this.gain; }
}

beforeEach(() => {
  made.length = 0;
  platform.mac = true;
  vi.stubGlobal("AudioContext", FakeContext);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("plays a barely audible tone on a Mac until it is stopped", () => {
  const stop = keepAwake();
  const [context] = made;
  expect(context.gain.gain.value).toBe(0.0005);
  expect(context.gain.connect).toHaveBeenCalledWith(context.destination);
  expect(context.tone.start).toHaveBeenCalledTimes(1);
  expect(context.close).not.toHaveBeenCalled();
  stop();
  expect(context.close).toHaveBeenCalledTimes(1);
});

it("stays silent on other systems", () => {
  platform.mac = false;
  keepAwake()();
  expect(made).toHaveLength(0);
});

it("never throws when the sound does not work, and still closes it", async () => {
  vi.stubGlobal("AudioContext", class { constructor() { throw new Error("kein Ton"); } });
  expect(() => keepAwake()()).not.toThrow();
  vi.stubGlobal("AudioContext", class extends FakeContext {
    createGain(): never { throw new Error("kaputt"); }
    override resume = vi.fn(() => Promise.reject(new Error("gesperrt")));
    override close = vi.fn(() => Promise.reject(new Error("schon zu")));
  });
  const stop = keepAwake();
  expect(stop).not.toThrow();
  expect(made.at(-1)?.close).toHaveBeenCalledTimes(1);
  await Promise.resolve();
});
