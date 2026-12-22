import { IDENTITY, inverseMatrix } from "../../lib/geometry";
import type { DragCompositor, DragPlacement, DragScene, LoadedDragScene, PlacedLayer } from "../types/drag-layers";
import { multiplyMatrix, placeLayer, renderedArea } from "./layer-placement";

const VERTEX = `#version 300 es
uniform mat3 placement;
uniform vec2 size;
uniform vec2 softness;
out vec2 pixel;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  pixel = corner * size + (corner - 0.5) * softness;
  vec3 position = placement * vec3(pixel, 1.0);
  gl_Position = vec4(position.xy, 0.0, position.z);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 size;
uniform vec2 softness;
uniform float opacity;
in vec2 pixel;
out vec4 color;
void main() {
  vec2 coverage = clamp(pixel / softness + 0.5, 0.0, 1.0) + clamp((size - pixel) / softness + 0.5, 0.0, 1.0) - 1.0;
  color = texture(image, pixel / size) * (opacity * coverage.x * coverage.y);
}`;

function link(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

export function createDragCompositor(canvas: HTMLCanvasElement, onLost: () => void): DragCompositor | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  const program = gl && !gl.isContextLost() ? link(gl) : null;
  if (!gl || !program) return null;
  const limit: number = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [placement, size, softness, opacity] = [uniform("placement"), uniform("size"), uniform("softness"), uniform("opacity")];
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let loaded: LoadedDragScene | null = null;

  const upload = (pixels: Uint8Array<ArrayBuffer>, width: number, height: number) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, width, height };
  };
  const paint = (image: LoadedDragScene["below"], placed: PlacedLayer | null, strength: number) => {
    if (!placed) return;
    gl.bindTexture(gl.TEXTURE_2D, image.texture);
    gl.uniformMatrix3fv(placement, false, placed.clip);
    gl.uniform2f(size, image.width, image.height);
    gl.uniform2f(softness, ...placed.softness);
    gl.uniform1f(opacity, strength);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const unload = () => {
    if (!loaded) return;
    for (const image of [loaded.below, loaded.above, ...loaded.layers.map((entry) => entry.image)]) if (image) gl.deleteTexture(image.texture);
    loaded = null;
  };
  const load = (scene: DragScene, comp: { width: number; height: number }, start: readonly DragPlacement[]) => {
    unload();
    const inverses = scene.layers.map((layer) => layer.placed ? inverseMatrix(start.find((placement) => placement.id === layer.id)?.matrix ?? IDENTITY) : IDENTITY);
    if (inverses.includes(null) || Math.max(scene.width, scene.height, ...scene.layers.flatMap((layer) => [layer.width, layer.height])) > limit) return false;
    if (canvas.width !== scene.width) canvas.width = scene.width;
    if (canvas.height !== scene.height) canvas.height = scene.height;
    gl.viewport(0, 0, scene.width, scene.height);
    loaded = {
      comp, width: scene.width, height: scene.height,
      cover: placeLayer(IDENTITY, { offset: [0, 0], scale: renderedArea(scene, comp).scale }, scene, comp),
      below: upload(scene.below, scene.width, scene.height),
      above: scene.above && upload(scene.above, scene.width, scene.height),
      layers: scene.layers.map((layer, index) => ({ layer, inverse: inverses[index] ?? IDENTITY, image: upload(layer.pixels, layer.width, layer.height) })),
    };
    if (gl.getError() === gl.NO_ERROR) return true;
    unload();
    return false;
  };
  canvas.addEventListener("webglcontextlost", onLost);
  return {
    load,
    draw(placements) {
      if (!loaded) return;
      const { below, above, layers, cover, comp } = loaded;
      paint(below, cover, 1);
      for (const { layer, inverse, image } of layers) {
        const placed = placements.find((candidate) => candidate.id === layer.id);
        if (placed) paint(image, placeLayer(multiplyMatrix(placed.matrix, inverse), layer, loaded, comp), layer.opacity);
      }
      if (above) paint(above, cover, 1);
    },
    unload,
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      unload();
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
