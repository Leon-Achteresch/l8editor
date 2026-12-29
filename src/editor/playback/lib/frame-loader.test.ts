import { expect, it, vi } from "vitest";
import { createFrameLoader } from "./frame-loader";

const settle = () => new Promise((resolve) => setTimeout(resolve));
const setup = (memory: ArrayBuffer | null, read = vi.fn(async (frame: number, offset: number | null) => {
  if (offset === null || !memory) return new Uint8Array(4).fill(frame).buffer;
  new Uint8Array(memory, offset, 4).fill(frame);
  return null;
})) => {
  const onError = vi.fn();
  return { read, onError, loader: createFrameLoader({ frameBytes: 4, slots: 3, memory, read, onLoad: vi.fn(), onError }) };
};

it.each([["gemeinsamer Speicher", new ArrayBuffer(12)], ["Übertragung", null]])("keeps only the wanted frames (%s)", async (_name, memory) => {
  const { loader, read } = setup(memory);
  loader.want([0, 1, 2, 3, 4]);
  await settle();
  expect([0, 1, 2].map((frame) => loader.get(frame)?.[0])).toEqual([0, 1, 2]);
  expect(loader.get(3)).toBeUndefined();
  loader.want([2, 3, 4]);
  await settle();
  expect([2, 3, 4].map((frame) => loader.get(frame)?.[0])).toEqual([2, 3, 4]);
  expect(loader.get(0)).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(5);
});

it("never overwrites a slot that is still being filled", async () => {
  const memory = new ArrayBuffer(12);
  const finish: (() => void)[] = [];
  const read = vi.fn((frame: number, offset: number | null) => new Promise<ArrayBuffer | null>((resolve) => {
    finish.push(() => { new Uint8Array(memory, offset ?? 0, 4).fill(frame); resolve(null); });
  }));
  const { loader } = setup(memory, read);
  loader.want([0, 1, 2]);
  loader.want([7, 8, 9]);
  expect(read).toHaveBeenCalledTimes(3);
  for (const done of finish.splice(0)) done();
  await settle();
  expect(read.mock.calls.slice(3).map(([frame]) => frame)).toEqual([7, 8, 9]);
  for (const done of finish.splice(0)) done();
  await settle();
  expect([7, 8, 9].map((frame) => loader.get(frame)?.[0])).toEqual([7, 8, 9]);
});

it("loads a one-frame loop only once although it is wanted for every tick", async () => {
  const { loader, read } = setup(null);
  loader.want([5, 5, 5]);
  await settle();
  expect(read).toHaveBeenCalledOnce();
});

it("reports a damaged frame once and stops loading", async () => {
  const { loader, onError, read } = setup(null, vi.fn(async () => new ArrayBuffer(2)));
  loader.want([0]);
  await settle();
  loader.want([1]);
  await settle();
  expect(onError).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledOnce();
});

it("ignores frames that arrive after disposal", async () => {
  const { loader, onError } = setup(null);
  loader.want([0]);
  loader.dispose();
  await settle();
  expect(loader.get(0)).toBeUndefined();
  expect(onError).not.toHaveBeenCalled();
});
