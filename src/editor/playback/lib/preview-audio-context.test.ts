import { afterEach, beforeEach, expect, it, vi } from "vitest";

const created: { sampleRate: number; state: string; close: () => void }[] = [];
let deviceRate = 48_000;

beforeEach(() => {
  vi.resetModules();
  created.length = 0;
  deviceRate = 48_000;
  vi.stubGlobal("AudioContext", class {
    state = "suspended";
    sampleRate: number;
    constructor({ sampleRate }: AudioContextOptions) { this.sampleRate = sampleRate ?? deviceRate; created.push(this); }
    close() { this.state = "closed"; }
  });
});
afterEach(() => vi.unstubAllGlobals());

const load = async () => (await import("./preview-audio-context")).previewAudioContext;

it("reuses one context and replaces it only after it was closed", async () => {
  const previewAudioContext = await load();
  expect(previewAudioContext()).toBe(previewAudioContext());
  created[0].close();
  expect(previewAudioContext()).toBe(created[1]);
});

it("lowers a device rate the engine cannot mix", async () => {
  deviceRate = 384_000;
  const previewAudioContext = await load();
  expect(previewAudioContext()?.sampleRate).toBe(48_000);
  expect(created[0].state).toBe("closed");
});

it("plays silently instead of failing when no context can be created", async () => {
  vi.stubGlobal("AudioContext", class { constructor() { throw new Error("no device"); } });
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await load())()).toBeNull();
  expect(report).toHaveBeenCalledOnce();
});
