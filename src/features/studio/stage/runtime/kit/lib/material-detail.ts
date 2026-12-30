import type { MeshPhysicalMaterial } from "three";

export type DetailKind = "clay" | "brushed" | "paper" | "wood" | "fabric";

const NOISE = `
varying vec3 vDetail;
uniform float detailScale;
uniform float detailPower;
float detailHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float detailNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(detailHash(i), detailHash(i + vec3(1., 0., 0.)), f.x), mix(detailHash(i + vec3(0., 1., 0.)), detailHash(i + vec3(1., 1., 0.)), f.x), f.y),
    mix(mix(detailHash(i + vec3(0., 0., 1.)), detailHash(i + vec3(1., 0., 1.)), f.x), mix(detailHash(i + vec3(0., 1., 1.)), detailHash(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
}
vec3 detailBump(vec3 place, vec3 normal, float height, float power) {
  vec3 dx = dFdx(place), dy = dFdy(place);
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
  float area = dot(dx, r1);
  vec3 slope = sign(area) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(max(abs(area), 1e-9) * normal - power * slope);
}`;

const HEIGHT: Record<DetailKind, string> = {
  clay: "(detailNoise(p * 9.) * .45 + detailNoise(p * 34.) * .55)",
  brushed: "(detailNoise(vec3(p.x * 1.4, p.y * 190., p.z * 190.)) * .7 + detailNoise(vec3(p.x * 5., p.y * 70., p.z * 70.)) * .3)",
  paper: "(detailNoise(p * 60.) * .55 + detailNoise(p * 140.) * .45)",
  wood: "(pow(sin((length(p.yz * vec2(1., 1.5) + vec2(1.7, .6)) + detailNoise(p * vec3(.5, 1.6, 1.6)) * .55) * 21.) * .5 + .5, 2.) * .7 + detailNoise(p * vec3(2.5, 70., 70.)) * .3)",
  fabric: "(abs(sin((p.x + p.y) * 120.) * sin((p.x - p.y + p.z) * 120.)) * .6 + detailNoise(p * 90.) * .4)",
};

const COLOR: Partial<Record<DetailKind, string>> = {
  wood: "diffuseColor.rgb *= mix(vec3(1.1, 1.06, 1.02), vec3(.66, .54, .43), detailHeight);",
  fabric: "diffuseColor.rgb *= .82 + .24 * detailHeight;",
  paper: "diffuseColor.rgb *= .965 + .05 * detailHeight;",
};

const ROUGH: Partial<Record<DetailKind, string>> = {
  brushed: "roughnessFactor = clamp(roughnessFactor * (.7 + .6 * detailHeight), .04, 1.);",
  clay: "roughnessFactor = clamp(roughnessFactor * (.9 + .2 * detailHeight), .04, 1.);",
};

const POWER: Record<DetailKind, number> = { clay: 0.0032, brushed: 0.0007, paper: 0.0012, wood: 0.0009, fabric: 0.0022 };

export function addDetail(material: MeshPhysicalMaterial, kind: DetailKind, scale: number): MeshPhysicalMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailScale = { value: scale };
    shader.uniforms.detailPower = { value: POWER[kind] / scale };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDetail;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDetail = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\nvec3 p = vDetail * detailScale;\nfloat detailHeight = ${HEIGHT[kind]};\n${COLOR[kind] ?? ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${ROUGH[kind] ?? ""}`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = detailBump(-vViewPosition, normal, detailHeight, detailPower);");
  };
  material.customProgramCacheKey = () => `detail:${kind}`;
  return material;
}
