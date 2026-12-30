import type * as THREE from "three";

const nextTurn = () => new Promise<void>((resolve) => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    channel.port1.close();
    resolve();
  };
  channel.port2.postMessage(null);
});

export function startReading(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): () => Promise<ArrayBuffer> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const { width, height } = target;
  const bytes = width * height * 4;
  const buffer = gl.createBuffer();
  renderer.setRenderTarget(target);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return async () => {
    while (fence) {
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.CONDITION_SATISFIED || state === gl.ALREADY_SIGNALED) break;
      if (state === gl.WAIT_FAILED || gl.isContextLost()) throw new Error("Die Grafikkarte hat das Bild nicht geliefert.");
      await nextTurn();
    }
    if (fence) gl.deleteSync(fence);
    const pixels = new ArrayBuffer(bytes);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, new Uint8Array(pixels));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
    return pixels;
  };
}
