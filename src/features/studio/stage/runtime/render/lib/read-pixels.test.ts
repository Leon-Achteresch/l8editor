import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { startReading } from "./read-pixels";

const SIGNALED = 1;

function read({ fence = {} as object | null, lostAfter = Infinity }) {
  let calls = 0;
  const nothing = () => undefined;
  const gl = {
    ALREADY_SIGNALED: SIGNALED, createBuffer: () => ({}), bindBuffer: nothing, bufferData: nothing, readPixels: nothing, flush: nothing, deleteSync: nothing, getBufferSubData: nothing, deleteBuffer: nothing,
    fenceSync: () => fence, clientWaitSync: () => SIGNALED, isContextLost: () => ++calls > lostAfter,
  };
  const renderer = { getContext: () => gl, setRenderTarget: nothing } as unknown as THREE.WebGLRenderer;
  return (async () => startReading(renderer, { width: 2, height: 2 } as THREE.WebGLRenderTarget)())();
}

describe("reading a picture", () => {
  it("delivers the pixels", async () => {
    expect((await read({})).byteLength).toBe(16);
  });

  it("never passes a lost picture on as a black one", async () => {
    await expect(read({ fence: null })).rejects.toThrow("Grafikkarte");
    await expect(read({ lostAfter: 0 })).rejects.toThrow("Grafikkarte");
    await expect(read({ lostAfter: 1 })).rejects.toThrow("Grafikkarte");
  });
});
