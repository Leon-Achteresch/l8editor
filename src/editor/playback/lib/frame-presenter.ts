import type { FramePixels, FramePresenter } from "../types/frame-presenter";

const TEXTURES = 2;
const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform int height;
out vec4 color;
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  color = texelFetch(image, ivec2(pixel.x, height - 1 - pixel.y), 0);
}`;

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  for (const shader of gl.getAttachedShaders(program) ?? []) gl.deleteShader(shader);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function createImages(gl: WebGL2RenderingContext, width: number, height: number) {
  const program = compile(gl);
  if (!program) return null;
  const textures = Array.from({ length: TEXTURES }, () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    return { texture, frame: -1 };
  });
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "height"), height);
  gl.viewport(0, 0, width, height);
  return { program, textures, shown: 0 };
}

function createGlPresenter(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, width: number, height: number): FramePresenter {
  const listeners = new AbortController();
  let images = createImages(gl, width, height);
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); images = null; }, { signal: listeners.signal });
  canvas.addEventListener("webglcontextrestored", () => { images = createImages(gl, width, height); }, { signal: listeners.signal });
  const upload = (frame: number, pixels: FramePixels) => {
    if (!images) return -1;
    const ready = images.textures.findIndex((slot) => slot.frame === frame);
    if (ready >= 0) return ready;
    const index = (images.shown + 1) % TEXTURES;
    gl.bindTexture(gl.TEXTURE_2D, images.textures[index].texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    images.textures[index].frame = frame;
    return index;
  };
  return {
    prepare: (frame, pixels) => { upload(frame, pixels); },
    show(frame, pixels) {
      const index = upload(frame, pixels);
      if (!images || index < 0) return;
      images.shown = index;
      gl.bindTexture(gl.TEXTURE_2D, images.textures[index].texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    reset() { for (const slot of images?.textures ?? []) slot.frame = -1; },
    dispose() {
      listeners.abort();
      for (const { texture } of images?.textures ?? []) gl.deleteTexture(texture);
      if (images) gl.deleteProgram(images.program);
      images = null;
    },
  };
}

function createCanvasPresenter(context: CanvasRenderingContext2D, width: number, height: number): FramePresenter {
  return {
    prepare: () => {},
    show: (_frame, pixels) => {
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength), width, height), 0, 0);
    },
    reset: () => {},
    dispose: () => {},
  };
}

let webGlWorks: boolean | null = null;

function supportsWebGl(width: number, height: number) {
  if (webGlWorks === null) {
    const probe = document.createElement("canvas").getContext("webgl2");
    webGlWorks = Boolean(probe && compile(probe) && Math.max(width, height) <= probe.getParameter(probe.MAX_TEXTURE_SIZE));
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webGlWorks;
}

const presenters = new WeakMap<HTMLCanvasElement, FramePresenter>();

export function framePresenter(canvas: HTMLCanvasElement, width: number, height: number): FramePresenter {
  const known = presenters.get(canvas);
  if (known && canvas.width === width && canvas.height === height) { known.reset(); return known; }
  known?.dispose();
  canvas.width = width;
  canvas.height = height;
  const gl = supportsWebGl(width, height) ? canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false }) : null;
  const context = gl ? null : canvas.getContext("2d", { alpha: false });
  if (!gl && !context) throw new Error("Die Videovorschau konnte nicht gestartet werden.");
  const presenter = gl ? createGlPresenter(canvas, gl, width, height) : context && createCanvasPresenter(context, width, height);
  if (!presenter) throw new Error("Die Videovorschau konnte nicht gestartet werden.");
  presenters.set(canvas, presenter);
  return presenter;
}
