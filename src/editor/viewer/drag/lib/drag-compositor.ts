import { IDENTITY } from "../../lib/geometry";
import type { DragCompositor, DragScene } from "../types/drag-layers";
import { clipMatrix } from "./layer-placement";

const VERTEX = `#version 300 es
uniform mat3 placement;
uniform vec2 size;
out vec2 pixel;
void main() {
  pixel = vec2(gl_VertexID & 1, gl_VertexID >> 1) * size;
  vec3 position = placement * vec3(pixel, 1.0);
  gl_Position = vec4(position.xy, 0.0, position.z);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 size;
uniform float opacity;
in vec2 pixel;
out vec4 color;
void main() { color = texture(image, pixel / size) * opacity; }`;

function link(gl: WebGL2RenderingContext) {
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

export function createDragCompositor(canvas: HTMLCanvasElement, scene: DragScene, comp: { width: number; height: number }): DragCompositor | null {
  canvas.width = scene.width;
  canvas.height = scene.height;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  const program = gl && !gl.isContextLost() ? link(gl) : null;
  if (!gl || !program) return null;
  const limit: number = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (scene.layers.some((layer) => Math.max(layer.width, layer.height) > limit)) return null;
  const upload = (pixels: Uint8Array<ArrayBuffer>, width: number, height: number) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, width, height };
  };
  const full = { offset: [0, 0] as [number, number], scale: scene.width / comp.width };
  const below = upload(scene.below, scene.width, scene.height);
  const above = scene.above && upload(scene.above, scene.width, scene.height);
  const layers = scene.layers.map((layer) => ({ layer, image: upload(layer.pixels, layer.width, layer.height) }));
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [placement, size, opacity] = [uniform("placement"), uniform("size"), uniform("opacity")];
  gl.useProgram(program);
  gl.viewport(0, 0, scene.width, scene.height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const paint = (image: typeof below, matrix: Float32Array<ArrayBuffer>, strength: number) => {
    gl.bindTexture(gl.TEXTURE_2D, image.texture);
    gl.uniformMatrix3fv(placement, false, matrix);
    gl.uniform2f(size, image.width, image.height);
    gl.uniform1f(opacity, strength);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const cover = clipMatrix(IDENTITY, full, comp);
  return {
    draw(placements) {
      paint(below, cover, 1);
      for (const { layer, image } of layers) {
        const placed = placements.find((candidate) => candidate.id === layer.id);
        if (placed) paint(image, clipMatrix(placed.matrix, layer, comp), layer.opacity);
      }
      if (above) paint(above, cover, 1);
    },
    dispose() {
      for (const image of [below, above, ...layers.map((entry) => entry.image)]) if (image) gl.deleteTexture(image.texture);
      gl.deleteProgram(program);
    },
  };
}
