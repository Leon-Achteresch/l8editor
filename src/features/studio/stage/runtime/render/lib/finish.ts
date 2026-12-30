import * as THREE from "three";
import type { Look } from "../types/look";
import { createPass } from "./full-screen";

const SEED_CYCLE = 997;
const BLOOM_SHARE = 0.22;

const FRAGMENT = `uniform sampler2D picture, glow, overlay;
uniform float exposure, bloom, grain, vignette, contrast, saturation, seed, hasOverlay, transparent;
uniform vec2 size;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 tone(vec3 c) {
  float start = .84, room = 1. - start;
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= start) return c;
  float next = 1. - room * room / (peak + room - start);
  float white = 1. - 1. / (.07 * (peak - next) + 1.);
  return mix(c * next / peak, vec3(next), white);
}
vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 uv = vec2(vUv.x, 1. - vUv.y);
  vec4 a = texture2D(picture, uv);
  float cover = clamp(a.a, 0., 1.);
  vec3 light = texture2D(glow, uv).rgb * bloom;
  vec3 c = cover > .0005 ? a.rgb / cover : vec3(0.);
  float glowCover = transparent > .5 ? clamp(max(light.r, max(light.g, light.b)), 0., 1.) : 0.;
  float alpha = transparent > .5 ? cover + glowCover * (1. - cover) : 1.;
  c = transparent > .5 ? (alpha > .0005 ? (c * cover + light) / alpha : vec3(0.)) : a.rgb + light;
  vec2 q = (uv - .5) * vec2(size.x / size.y, 1.) / max(1., size.x / size.y) * 2.;
  c *= 1. - vignette * smoothstep(.45, 1.35, length(q));
  c = encode(clamp(tone(c * exposure), 0., 1.));
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = (mix(vec3(l), c, saturation) - .5) * contrast + .5;
  float n = hash(gl_FragCoord.xy + seed * vec2(37., 17.)) + hash(gl_FragCoord.xy * 1.7 + seed * 11.) - 1.;
  c = clamp(c + n * (grain * (.4 + .6 * (1. - abs(2. * l - 1.))) + .002), 0., 1.);
  if (hasOverlay > .5) {
    vec4 o = texture2D(overlay, uv);
    float mixed = o.a + alpha * (1. - o.a);
    c = mixed > .0005 ? (o.rgb + c * alpha * (1. - o.a)) / mixed : vec3(0.);
    alpha = mixed;
  }
  gl_FragColor = vec4(c, alpha);
}`;

export interface Finish {
  draw: (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, frame: FinishFrame) => void;
  dispose: () => void;
}

export interface FinishFrame {
  picture: THREE.Texture;
  glow: THREE.Texture | null;
  overlay: THREE.Texture | null;
  look: Look;
  index: number;
  transparent: boolean;
}

export function createFinish(): Finish {
  const pass = createPass(FRAGMENT, {
    picture: { value: null as THREE.Texture | null }, glow: { value: null as THREE.Texture | null }, overlay: { value: null as THREE.Texture | null },
    exposure: { value: 1 }, bloom: { value: 0 }, grain: { value: 0 }, vignette: { value: 0 }, contrast: { value: 1 }, saturation: { value: 1 },
    seed: { value: 0 }, hasOverlay: { value: 0 }, transparent: { value: 0 }, size: { value: new THREE.Vector2() },
  });
  return {
    draw(renderer, target, { picture, glow, overlay, look, index, transparent }) {
      const { uniforms } = pass;
      uniforms.picture.value = picture;
      uniforms.glow.value = glow;
      uniforms.overlay.value = overlay;
      uniforms.hasOverlay.value = overlay ? 1 : 0;
      uniforms.transparent.value = transparent ? 1 : 0;
      uniforms.exposure.value = look.exposure;
      uniforms.bloom.value = glow ? look.bloom * BLOOM_SHARE : 0;
      uniforms.grain.value = look.grain;
      uniforms.vignette.value = transparent ? 0 : look.vignette;
      uniforms.contrast.value = look.contrast;
      uniforms.saturation.value = look.saturation;
      uniforms.seed.value = index % SEED_CYCLE;
      uniforms.size.value.set(target.width, target.height);
      pass.draw(renderer, target);
    },
    dispose: pass.dispose,
  };
}
