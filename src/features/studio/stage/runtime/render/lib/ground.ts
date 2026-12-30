import * as THREE from "three";
import type { Ground, GroundSurface } from "../types/ground";
import type { EnvironmentName } from "../types/look";
import { ENVIRONMENTS } from "./environment-presets";
import { markGround } from "./ground-marker";
import { GROUND_FRAGMENT, GROUND_VERTEX, MAX_WASHES } from "./ground-shader";
import { createMirror } from "./mirror";

const FULLY_VISIBLE = 1e5;

function groundUniforms(surface: GroundSurface, level: number) {
  return {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    color: { value: new THREE.Color(surface.color) },
    colorTop: { value: new THREE.Color(surface.colorTop ?? surface.color) },
    center: { value: new THREE.Vector3(0, level, 0) },
    washFrom: { value: Array.from({ length: MAX_WASHES }, () => new THREE.Vector3(0, 1, 0)) },
    washColor: { value: Array.from({ length: MAX_WASHES }, () => new THREE.Color(0)) },
    shadow: { value: surface.shadow },
    fade: { value: surface.fade || FULLY_VISIBLE },
    catcher: { value: surface.catcher ? 1 : 0 },
    reflection: { value: surface.catcher ? 0 : surface.reflection },
    blur: { value: surface.blur },
    seed: { value: 0 },
    focal: { value: 1 },
    aspect: { value: 1 },
    level: { value: level },
    mirror: { value: null as THREE.Texture | null },
    mirrorDepth: { value: null as THREE.Texture | null },
    mirrorRows: { value: 1 },
  };
}

export function createGround(geometry: THREE.BufferGeometry, surface: GroundSurface, level: number): Ground {
  const uniforms = groundUniforms(surface, level);
  const seeThrough = surface.catcher || surface.fade > 0;
  const material = new THREE.ShaderMaterial({ vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, uniforms, lights: true, side: THREE.DoubleSide, transparent: seeThrough, depthWrite: !seeThrough });
  const mesh = markGround(new THREE.Mesh(geometry, material));
  const mirror = createMirror();
  mesh.receiveShadow = true;
  mesh.renderOrder = seeThrough ? -1 : 0;
  return {
    mesh,
    tint: surface.catcher ? null : uniforms.color.value,
    useEnvironment(name) {
      const { washes } = ENVIRONMENTS[name as EnvironmentName];
      uniforms.washColor.value.forEach((color, index) => {
        const wash = washes[index];
        uniforms.washFrom.value[index].fromArray(wash?.from ?? [0, 1, 0]);
        color.set(wash?.color ?? "#000").multiplyScalar(wash?.power ?? 0);
      });
    },
    beforeSubFrame(context) {
      uniforms.seed.value = context.seed;
      if (uniforms.reflection.value <= 0 || !mesh.visible) return;
      mirror.render(context, level, mesh);
      const seen = mirror.result();
      uniforms.mirror.value = seen?.textures[0] ?? null;
      uniforms.mirrorDepth.value = seen?.textures[1] ?? null;
      uniforms.mirrorRows.value = seen?.height ?? 1;
      uniforms.aspect.value = context.width / context.height;
      uniforms.focal.value = context.camera.projectionMatrix.elements[5] / 2;
    },
    dispose() {
      mirror.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
