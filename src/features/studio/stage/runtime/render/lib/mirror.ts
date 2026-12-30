import * as THREE from "three";
import type { SubFrameContext } from "../types/picture";
import { createPass, createTarget } from "./full-screen";

const SCALE = 0.5;
const RESOLVE = `uniform sampler2D source, sourceDepth; uniform mat4 toWorld; uniform float level;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 height;
void main() {
  float depth = texture(sourceDepth, vUv).r;
  vec4 place = toWorld * vec4(vec3(vUv, depth) * 2. - 1., 1.);
  float above = place.y / place.w - level;
  float seen = depth < 1. && above > -.02 ? 1. : 0.;
  vec4 c = texture(source, vUv);
  color = vec4(min(c.rgb, vec3(4.)), 1.) * seen;
  height = vec4(max(above, 0.) * seen, seen, 0., 1.);
}`;

export interface Mirror {
  result: () => THREE.WebGLRenderTarget | null;
  render: (context: SubFrameContext, level: number, hidden: THREE.Object3D) => void;
  dispose: () => void;
}

export function createMirror(): Mirror {
  const camera = new THREE.PerspectiveCamera();
  const toWorld = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const back = new THREE.Vector3();
  const place = new THREE.Vector3();
  const resolve = createPass(RESOLVE, { source: { value: null as THREE.Texture | null }, sourceDepth: { value: null as THREE.Texture | null }, toWorld: { value: toWorld }, level: { value: 0 } }, { glslVersion: THREE.GLSL3 });
  let target: THREE.WebGLRenderTarget | null = null;
  let filtered: THREE.WebGLRenderTarget | null = null;
  camera.matrixAutoUpdate = false;

  function sized(width: number, height: number): THREE.WebGLRenderTarget {
    const [w, h] = [Math.max(2, Math.round(width * SCALE)), Math.max(2, Math.round(height * SCALE))];
    if (target?.width === w && target.height === h) return target;
    target?.dispose();
    filtered?.dispose();
    filtered = createTarget(w, h, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    target = createTarget(w, h, { depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    return target;
  }

  function follow(source: THREE.PerspectiveCamera, level: number) {
    source.matrixWorld.extractBasis(right, up, back);
    place.setFromMatrixPosition(source.matrixWorld);
    right.set(-right.x, right.y, -right.z);
    up.y = -up.y;
    back.y = -back.y;
    camera.matrix.makeBasis(right, up, back).setPosition(place.x, 2 * level - place.y, place.z);
    camera.matrixWorld.copy(camera.matrix);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    camera.projectionMatrix.copy(source.projectionMatrix);
    camera.projectionMatrix.elements[8] *= -1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    toWorld.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  }

  return {
    result: () => filtered,
    render({ renderer, scene, camera: source, width, height }, level, hidden) {
      const surface = sized(width, height);
      follow(source, level);
      const { visible } = hidden;
      const { background } = scene;
      const parent = camera.parent;
      hidden.visible = false;
      scene.background = null;
      renderer.autoClear = true;
      renderer.setRenderTarget(surface);
      renderer.render(scene, camera);
      hidden.visible = visible;
      scene.background = background;
      camera.parent = parent;
      resolve.uniforms.source.value = surface.texture;
      resolve.uniforms.sourceDepth.value = surface.depthTexture;
      resolve.uniforms.level.value = level;
      resolve.draw(renderer, filtered);
    },
    dispose() {
      target?.dispose();
      filtered?.dispose();
      resolve.dispose();
    },
  };
}
