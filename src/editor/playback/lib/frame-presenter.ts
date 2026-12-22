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
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function createGlPresenter(gl: WebGL2RenderingContext, width: number, height: number): FramePresenter | null {
  const program = compile(gl);
  if (!program || Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return null;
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
  let shown = 0;
  const upload = (frame: number, pixels: FramePixels) => {
    const ready = textures.findIndex((slot) => slot.frame === frame);
    if (ready >= 0) return ready;
    const index = (shown + 1) % TEXTURES;
    gl.bindTexture(gl.TEXTURE_2D, textures[index].texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    textures[index].frame = frame;
    return index;
  };
  return {
    prepare: (frame, pixels) => { upload(frame, pixels); },
    show(frame, pixels) {
      shown = upload(frame, pixels);
      gl.bindTexture(gl.TEXTURE_2D, textures[shown].texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    reset() { for (const slot of textures) slot.frame = -1; },
    dispose() {
      for (const { texture } of textures) gl.deleteTexture(texture);
      gl.deleteProgram(program);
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

const presenters = new WeakMap<HTMLCanvasElement, FramePresenter>();

function createFramePresenter(canvas: HTMLCanvasElement, width: number, height: number): FramePresenter {
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  const presenter = gl && !gl.isContextLost() ? createGlPresenter(gl, width, height) : null;
  if (presenter) return presenter;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Die Videovorschau konnte nicht gestartet werden.");
  return createCanvasPresenter(context, width, height);
}

export function framePresenter(canvas: HTMLCanvasElement, width: number, height: number): FramePresenter {
  const known = presenters.get(canvas);
  const lost = canvas.dataset.contextLost === "true";
  if (known && !lost && canvas.width === width && canvas.height === height) { known.reset(); return known; }
  if (!known) {
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); canvas.dataset.contextLost = "true"; });
    canvas.addEventListener("webglcontextrestored", () => { presenters.delete(canvas); delete canvas.dataset.contextLost; });
  }
  known?.dispose();
  const presenter = createFramePresenter(canvas, width, height);
  presenters.set(canvas, presenter);
  return presenter;
}
