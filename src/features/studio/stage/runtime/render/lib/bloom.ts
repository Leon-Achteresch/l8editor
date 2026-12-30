import * as THREE from "three";
import { createPass, createTarget } from "./full-screen";

const LEVELS = 6;

const DOWN = `uniform sampler2D source; uniform vec2 pixel; uniform float from;
void main() {
  vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec3 s = texture2D(source, vUv + vec2(x, y) * pixel).rgb;
    float l = max(s.r, max(s.g, s.b));
    if (from > 0.) s *= smoothstep(from, from * 2.4, l);
    c += min(s, vec3(8.)) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
  }
  gl_FragColor = vec4(c / 16., 1.);
}`;

const UP = `uniform sampler2D source, lower; uniform vec2 pixel;
void main() {
  vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(lower, vUv + vec2(x, y) * pixel).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
  gl_FragColor = vec4(texture2D(source, vUv).rgb * .8 + c / 16., 1.);
}`;

export interface Bloom {
  render: (renderer: THREE.WebGLRenderer, source: THREE.Texture, from: number) => THREE.Texture;
  dispose: () => void;
}

export function createBloom(width: number, height: number): Bloom {
  const sizes = Array.from({ length: LEVELS }, (_, index) => [Math.max(2, width >> (index + 1)), Math.max(2, height >> (index + 1))] as const);
  const downs = sizes.map(([w, h]) => createTarget(w, h));
  const ups = sizes.slice(0, -1).map(([w, h]) => createTarget(w, h));
  const down = createPass(DOWN, { source: { value: null as THREE.Texture | null }, pixel: { value: new THREE.Vector2() }, from: { value: 0 } });
  const up = createPass(UP, { source: { value: null as THREE.Texture | null }, lower: { value: null as THREE.Texture | null }, pixel: { value: new THREE.Vector2() } });
  return {
    render(renderer, source, from) {
      let input = source;
      downs.forEach((target, index) => {
        down.uniforms.source.value = input;
        down.uniforms.pixel.value.set(1 / target.width, 1 / target.height);
        down.uniforms.from.value = index === 0 ? from : 0;
        down.draw(renderer, target);
        input = target.texture;
      });
      let lower = downs[LEVELS - 1];
      for (let index = LEVELS - 2; index >= 0; index--) {
        up.uniforms.source.value = downs[index].texture;
        up.uniforms.lower.value = lower.texture;
        up.uniforms.pixel.value.set(1 / lower.width, 1 / lower.height);
        up.draw(renderer, ups[index]);
        lower = ups[index];
      }
      return lower.texture;
    },
    dispose() {
      [...downs, ...ups].forEach((target) => target.dispose());
      down.dispose();
      up.dispose();
    },
  };
}
