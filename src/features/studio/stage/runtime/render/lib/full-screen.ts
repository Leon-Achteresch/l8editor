import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

export interface Pass<U extends Record<string, THREE.IUniform>> {
  uniforms: U;
  draw: (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) => void;
  dispose: () => void;
}

export function createPass<U extends Record<string, THREE.IUniform>>(fragment: string, uniforms: U, extra: THREE.ShaderMaterialParameters = {}): Pass<U> {
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: `varying vec2 vUv;\n${fragment}`, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });
  const quad = new FullScreenQuad(material);
  return {
    uniforms,
    draw(renderer, target) {
      renderer.setRenderTarget(target);
      quad.render(renderer);
    },
    dispose() { material.dispose(); quad.dispose(); },
  };
}

export function createTarget(width: number, height: number, options: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...options });
}
