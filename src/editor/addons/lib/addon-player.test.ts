import { beforeEach, expect, it, vi } from "vitest";
import { PLAN } from "../test/addons";
import { AddonPlayer } from "./addon-player";
import { addonPlanSchema, readFramePacket } from "./addon-preview";

const plan = addonPlanSchema.parse(PLAN);
const pixels = () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
let next: FrameRequestCallback = () => {};
let drawn: unknown[] = [];

function player() {
  const canvas = document.createElement("canvas");
  const progress = document.createElement("span");
  vi.spyOn(canvas, "getContext").mockReturnValue({ putImageData: (image: unknown) => { drawn.push(image); } } as never);
  const onRest = vi.fn();
  return { created: new AddonPlayer(canvas, progress, onRest), progress, onRest };
}

beforeEach(() => {
  drawn = [];
  vi.stubGlobal("ImageData", class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => { next = callback; return 7; });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
});

it("shows the first picture at once and plays the frames in order", () => {
  const { created, progress } = player();
  created.load(plan);
  created.add(2, pixels());
  expect(drawn).toHaveLength(1);
  for (const index of [0, 1, 3]) created.add(index, pixels());
  created.play();
  next(0);
  next(500);
  next(1000);
  expect(drawn).toHaveLength(4);
  expect(progress.style.transform).toBe("scaleX(0.5)");
  next(2000);
  expect(progress.style.transform).toBe("scaleX(0)");
});

it("waits for missing frames instead of skipping them", () => {
  const { created, progress } = player();
  created.load(plan);
  created.add(0, pixels());
  created.play();
  next(0);
  next(60_000);
  expect(Number(/[\d.]+/.exec(progress.style.transform)?.[0])).toBeLessThan(0.25);
});

it("keeps the old picture until the next version arrives and ignores surplus frames", () => {
  const { created } = player();
  created.load(plan);
  created.add(0, pixels());
  created.load(plan);
  expect(drawn).toHaveLength(1);
  created.add(99, pixels());
  expect(drawn).toHaveLength(1);
  created.add(1, pixels());
  expect(drawn).toHaveLength(2);
});

it("comes to rest after eight rounds and starts again for a new version", () => {
  const { created, onRest } = player();
  created.load(plan);
  for (const index of [0, 1, 2, 3]) created.add(index, pixels());
  created.play();
  for (let round = 0; round <= 8; round += 1) next(round * 2000);
  expect(onRest).toHaveBeenCalledOnce();
  const scheduled = vi.mocked(window.requestAnimationFrame).mock.calls.length;
  created.load(plan);
  created.play();
  expect(window.requestAnimationFrame).toHaveBeenCalledTimes(scheduled + 1);
});

it("stops its clock when it is paused or removed", () => {
  const { created } = player();
  created.load(plan);
  created.play();
  created.pause();
  created.play();
  created.dispose();
  expect(window.cancelAnimationFrame).toHaveBeenCalledTimes(2);
});

it("reads the frame number behind the pixels and rejects broken packets", () => {
  const packet = new ArrayBuffer(20);
  const view = new DataView(packet);
  [0x38465245, 1, 1].forEach((value, index) => view.setUint32(index * 4, value, true));
  view.setUint32(16, 5, true);
  expect(readFramePacket(packet)).toMatchObject({ index: 5, pixels: { width: 1, height: 1 } });
  expect(() => readFramePacket(new ArrayBuffer(3))).toThrow();
  expect(() => readFramePacket("nein")).toThrow();
});
