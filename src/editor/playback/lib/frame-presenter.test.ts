import { beforeEach, expect, it, vi } from "vitest";

const calls: string[] = [];

function fakeGl() {
  return new Proxy({}, { get: (_target, name: string) => {
    if (name === "getParameter") return () => 16_384;
    if (name === "getProgramParameter") return () => true;
    if (name === "getAttachedShaders") return () => [{}, {}];
    if (name === "getExtension") return () => null;
    if (/^(create|getUniformLocation)/.test(name)) return () => ({});
    if (/^[A-Z_0-9]+$/.test(name)) return name;
    return () => { calls.push(name); };
  } });
}

function canvasWith(contexts: Record<string, unknown>) {
  const canvas = document.createElement("canvas");
  canvas.getContext = vi.fn((type: string) => contexts[type] ?? null) as never;
  return canvas;
}

const load = async (webgl: boolean) => {
  vi.resetModules();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((type: string) => webgl && type === "webgl2" ? fakeGl() : null) as never);
  return (await import("./frame-presenter")).framePresenter;
};
const pixels = new Uint8Array(16);
const count = (name: string) => calls.filter((call) => call === name).length;

beforeEach(() => { calls.length = 0; });

it("uploads a prepared frame only once and draws it when it is due", async () => {
  const framePresenter = await load(true);
  const presenter = framePresenter(canvasWith({ webgl2: fakeGl() }), 2, 2);
  presenter.show(0, pixels);
  presenter.prepare(1, pixels);
  expect([count("texSubImage2D"), count("drawArrays")]).toEqual([2, 1]);
  presenter.show(1, pixels);
  expect([count("texSubImage2D"), count("drawArrays")]).toEqual([2, 2]);
});

it("reuses the presenter of a canvas but never pixels of an earlier preview", async () => {
  const framePresenter = await load(true);
  const canvas = canvasWith({ webgl2: fakeGl() });
  const first = framePresenter(canvas, 2, 2);
  first.show(0, pixels);
  expect(framePresenter(canvas, 2, 2)).toBe(first);
  first.show(0, pixels);
  expect(count("texSubImage2D")).toBe(2);
  expect(framePresenter(canvas, 4, 2)).not.toBe(first);
  expect(count("deleteProgram")).toBe(1);
  expect(count("deleteTexture")).toBe(2);
});

it("survives a lost graphics context and draws again after it returns", async () => {
  const framePresenter = await load(true);
  const canvas = canvasWith({ webgl2: fakeGl() });
  const presenter = framePresenter(canvas, 2, 2);
  presenter.show(0, pixels);
  const lost = new Event("webglcontextlost", { cancelable: true });
  canvas.dispatchEvent(lost);
  expect(lost.defaultPrevented).toBe(true);
  presenter.show(1, pixels);
  expect(count("drawArrays")).toBe(1);
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  presenter.show(1, pixels);
  expect([count("texSubImage2D"), count("drawArrays")]).toEqual([2, 2]);
});

it("falls back to a 2D canvas without asking the same canvas for WebGL first", async () => {
  const framePresenter = await load(false);
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  const putImageData = vi.fn();
  const canvas = canvasWith({ "2d": { putImageData } });
  framePresenter(canvas, 2, 2).show(0, pixels);
  expect(putImageData).toHaveBeenCalledOnce();
  expect(vi.mocked(canvas.getContext).mock.calls.map(([type]) => type)).toEqual(["2d"]);
  vi.unstubAllGlobals();
});
