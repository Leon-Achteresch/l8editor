import * as THREE from "three";
import type { EnvironmentName } from "../types/look";
import { ENVIRONMENTS } from "./environment-presets";

const MAX_BOXES = 6;
const TINT = 0.78;
const MAP_SIZE = 512;
const DIFFUSE_SHARE = "0.5";
const STILL_NOISE = "float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;";
const MOVING_NOISE = "float phi = fract( interleavedGradientNoise( gl_FragCoord.xy ) + shadowRadius * 97.0 ) * PI2;";
const LAMP_GLINT = `
#ifdef STANDARD
  reflectedLight.directSpecular *= smoothstep(.12, .5, material.roughness);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= smoothstep(.12, .5, material.clearcoatRoughness);
  #endif
#endif
`;
const PLAIN_DIFFUSE = "return PI * envMapColor.rgb * envMapIntensity;";

const VERTEX = "varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
const FRAGMENT = `
varying vec3 vDirection;
uniform vec3 top, horizon, bottom;
uniform float power, tinted;
uniform vec3 tint;
uniform vec3 boxFrom[${MAX_BOXES}], boxColor[${MAX_BOXES}];
uniform vec3 boxShape[${MAX_BOXES}];
void main() {
  vec3 d = normalize(vDirection);
  vec3 c = mix(horizon, d.y > 0. ? top : bottom, smoothstep(0., .75, abs(d.y))) * power;
  float set = max(smoothstep(.45, -.55, d.z) * smoothstep(.75, .1, d.y), smoothstep(.05, -.5, d.y) * .8);
  c = mix(c, tint * mix(.9, .65, smoothstep(0., -1., d.y)), set * tinted);
  for (int i = 0; i < ${MAX_BOXES}; i++) {
    float far = length(boxFrom[i]);
    if (far < .01) continue;
    vec3 n = boxFrom[i] / far;
    float along = dot(d, n);
    if (along <= .05) continue;
    vec3 side = normalize(cross(abs(n.y) > .92 ? vec3(0., 0., 1.) : vec3(0., 1., 0.), n));
    vec3 up = cross(n, side);
    vec2 p = vec2(dot(d, side), dot(d, up)) / along * far;
    vec2 q = abs(p) - boxShape[i].xy;
    float outside = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
    float soft = boxShape[i].z;
    float mask = 1. - smoothstep(-soft, soft * .35, outside);
    float glow = 1. - .35 * smoothstep(0., 1., length(p / boxShape[i].xy) * .7);
    c = mix(c, boxColor[i] * glow, mask);
  }
  gl_FragColor = vec4(c, 1.);
}`;

THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll(STILL_NOISE, MOVING_NOISE);
THREE.ShaderChunk.lights_fragment_begin += LAMP_GLINT;
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(PLAIN_DIFFUSE, PLAIN_DIFFUSE.replace(";", ` * ${DIFFUSE_SHARE};`));

export interface EnvironmentBaker {
  texture: (name: EnvironmentName, tint: THREE.Color | null) => THREE.Texture;
  dispose: () => void;
}

export function createEnvironmentBaker(renderer: THREE.WebGLRenderer): EnvironmentBaker {
  const generator = new THREE.PMREMGenerator(renderer);
  const baked = new Map<string, THREE.WebGLRenderTarget>();
  const vectors = () => Array.from({ length: MAX_BOXES }, () => new THREE.Vector3());
  const colors = () => Array.from({ length: MAX_BOXES }, () => new THREE.Color());
  const uniforms = {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, power: { value: 1 }, tint: { value: new THREE.Color() }, tinted: { value: 0 },
    boxFrom: { value: vectors() }, boxShape: { value: vectors() }, boxColor: { value: colors() },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.BackSide, depthWrite: false });
  const geometry = new THREE.SphereGeometry(20, 64, 32);
  const room = new THREE.Scene().add(new THREE.Mesh(geometry, material));

  function bake(name: EnvironmentName, tint: THREE.Color | null) {
    const preset = ENVIRONMENTS[name];
    uniforms.top.value.set(preset.top);
    uniforms.horizon.value.set(preset.horizon);
    uniforms.bottom.value.set(preset.bottom);
    uniforms.power.value = preset.power * preset.ambient;
    uniforms.tinted.value = tint ? TINT : 0;
    if (tint) uniforms.tint.value.copy(tint);
    for (let index = 0; index < MAX_BOXES; index++) {
      const box = preset.softboxes[index];
      uniforms.boxFrom.value[index].fromArray(box?.from ?? [0, 0, 0]);
      uniforms.boxShape.value[index].set(box?.size[0] ?? 1, box?.size[1] ?? 1, box?.edge ?? 0.18);
      uniforms.boxColor.value[index].set(box?.color ?? "#000").multiplyScalar(box?.power ?? 0);
    }
    return generator.fromScene(room, 0, 0.1, 100, { size: MAP_SIZE });
  }

  return {
    texture(name, tint) {
      const key = `${name}:${tint?.getHexString() ?? ""}`;
      const target = baked.get(key) ?? bake(name, tint);
      baked.set(key, target);
      return target.texture;
    },
    dispose() {
      baked.forEach((target) => target.dispose());
      generator.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
