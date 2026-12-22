import type { FakeDraw, FakeWebGl } from "../types/fake-webgl";

export function fakeWebGl(canvas: HTMLCanvasElement, maxTexture = 4096): FakeWebGl {
  const live = new Set<object>();
  const created: Record<string, number> = {};
  const draws: FakeDraw[] = [];
  const uniforms: Record<string, number[]> = {};
  let bound: object | null = null;
  let lost = false;
  const create = (kind: string) => () => {
    const item = { kind };
    live.add(item);
    created[kind] = (created[kind] ?? 0) + 1;
    return item;
  };
  const remove = (item: object) => { live.delete(item); };
  const setUniform = (name: string, ...values: number[]) => { uniforms[name] = values; };
  const lose = () => { lost = true; canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })); };
  const known: Record<string, unknown> = {
    NO_ERROR: 0, MAX_TEXTURE_SIZE: "max-texture", LINK_STATUS: "link",
    createTexture: create("texture"), createProgram: create("program"), createShader: create("shader"),
    deleteTexture: remove, deleteProgram: remove, deleteShader: remove,
    getProgramParameter: () => !lost, getParameter: () => maxTexture, isContextLost: () => lost, getError: () => lost ? 1 : 0,
    getUniformLocation: (_program: object, name: string) => name,
    uniformMatrix3fv: (name: string, _transpose: boolean, matrix: Float32Array) => setUniform(name, ...matrix),
    uniform2f: setUniform, uniform1f: setUniform,
    bindTexture: (_target: number, texture: object | null) => { bound = texture; },
    drawArrays: () => { draws.push({ texture: bound, uniforms: { ...uniforms } }); },
    getExtension: () => ({ loseContext: lose }),
  };
  const context = new Proxy(known, { get: (target, name) => typeof name === "string" && name in target ? target[name] : () => undefined });
  return { context: context as unknown as WebGL2RenderingContext, draws, live, created, lose };
}
