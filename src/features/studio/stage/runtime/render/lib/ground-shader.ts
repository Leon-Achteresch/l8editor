export const MAX_WASHES = 2;

export const GROUND_VERTEX = `
varying vec3 vWorld;
varying vec3 vWorldNormal;
varying vec3 vView;
varying vec3 vViewNormal;
varying vec4 vClip;
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
  vViewNormal = normalize(transformedNormal);
  vView = mvPosition.xyz;
  vClip = gl_Position;
}`;

export const GROUND_FRAGMENT = `
varying vec3 vWorld;
varying vec3 vWorldNormal;
varying vec3 vView;
varying vec3 vViewNormal;
varying vec4 vClip;
uniform vec3 color, colorTop, center;
uniform vec3 washFrom[${MAX_WASHES}], washColor[${MAX_WASHES}];
uniform float shadow, fade, catcher, reflection, blur, seed, focal, aspect, mirrorRows;
uniform sampler2D mirror, mirrorDepth;
uniform float level;
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>

float spread(float height, float distance) { return blur * height / (height + distance) * focal; }

float mirrorHeight(vec2 uv, float radius, float fallback) {
  vec4 found = textureLod(mirrorDepth, uv, log2(max(1., radius * mirrorRows)));
  return (found.r + fallback * .02) / (found.g + .02);
}

vec4 mirrored(vec2 uv, float distance) {
  float height = mirrorHeight(uv, spread(2., distance), 1.);
  height = mirrorHeight(uv, spread(height, distance), height);
  float radius = spread(height, distance);
  vec3 dice = fract(vec3(gl_FragCoord.xyx) * .1031 + seed * vec3(.618034, .754878, .56984));
  dice += dot(dice, dice.yzx + 33.33);
  float turn = fract((dice.x + dice.y) * dice.z) * PI2;
  float r = sqrt(fract((dice.x + dice.z) * dice.y)) * radius * .6;
  return textureLod(mirror, uv + vec2(cos(turn) / aspect, sin(turn)) * r, log2(max(1., radius * mirrorRows * 1.1)));
}

void main() {
  float keyLit = 1., skyLit = 1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
    DirectionalLightShadow keyShadow = directionalLightShadows[0];
    DirectionalLightShadow skyShadow = directionalLightShadows[1];
    keyLit = getShadow(directionalShadowMap[0], keyShadow.shadowMapSize, 1., keyShadow.shadowBias, keyShadow.shadowRadius, vDirectionalShadowCoord[0]);
    skyLit = getShadow(directionalShadowMap[1], skyShadow.shadowMapSize, 1., skyShadow.shadowBias, skyShadow.shadowRadius, vDirectionalShadowCoord[1]);
  #endif
  float keyShare = directionalLights[0].color.g / max(directionalLights[0].color.g + directionalLights[1].color.g * 1.9, 1e-3);
  float dark = shadow * clamp(keyShare * (1. - keyLit) + (1. - keyShare) * (1. - skyLit), 0., 1.);
  float away = length(vWorld.xz - center.xz);
  float edge = 1. - smoothstep(fade * .45, fade, away);
  if (catcher > .5) {
    gl_FragColor = vec4(0., 0., 0., dark * edge);
    return;
  }
  vec3 normal = normalize(vWorldNormal);
  if (dot(normal, cameraPosition - vWorld) < 0.) normal = -normal;
  vec3 base = mix(color, colorTop, smoothstep(level + .5, level + 9., vWorld.y));
  float wall = 1. - smoothstep(.55, .95, abs(normal.y));
  float pool = 1. + .035 * wall * (1. - smoothstep(1.5, 5., length(vec2(vWorld.x - center.x, (vWorld.y - level - 1.6) * 1.2))));
  pool *= 1. - .3 * smoothstep(4.5, 16., length(vec2(vWorld.x - center.x, max(0., vWorld.y - level - 1.) * 1.5)));
  pool *= 1. - .22 * smoothstep(2.5, 10., vWorld.z - center.z);
  vec3 c = pow(max(base, vec3(1e-4)), vec3(1. + (1. - min(pool, 1.)) * .9)) * mix(.55 + .45 * min(pool, 1.), 1., .4) * max(pool, 1.) * mix(mix(vec3(.1), base, .3), vec3(1.), 1. - dark);
  vec3 lamps = vec3(0.);
  vec3 geometryPosition = vView;
  vec3 facing = normalize(vViewNormal);
  if (dot(facing, vView) > 0.) facing = -facing;
  IncidentLight lamp;
  #if NUM_POINT_LIGHTS > 0
    PointLight pointLight;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      pointLight = pointLights[i];
      getPointLightInfo(pointLight, geometryPosition, lamp);
      lamps += lamp.color * saturate(dot(facing, lamp.direction));
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
    SpotLight spotLight;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
      spotLight = spotLights[i];
      getSpotLightInfo(spotLight, geometryPosition, lamp);
      lamps += lamp.color * saturate(dot(facing, lamp.direction));
    }
    #pragma unroll_loop_end
  #endif
  c += base * lamps * RECIPROCAL_PI;
  for (int i = 0; i < ${MAX_WASHES}; i++) {
    vec3 to = washFrom[i] - (vWorld - center);
    float far = dot(to, to);
    c += (base * .7 + .035) * washColor[i] * saturate(dot(normal, to / sqrt(far)) * .8 + .2) / (1. + far * .045) * (1. - dark * .6);
  }
  if (reflection > 0. && normal.y > .7) {
    vec3 toCamera = cameraPosition - vWorld;
    float distance = length(toCamera);
    float grazing = 1. - saturate(dot(normal, toCamera / distance));
    float strength = reflection * mix(.35, 1., pow(grazing, 3.)) * smoothstep(.7, .98, normal.y);
    vec2 screen = vClip.xy / vClip.w * .5 + .5;
    vec4 seen = mirrored(vec2(1. - screen.x, screen.y), distance);
    c = c * (1. - strength * seen.a * .75) + seen.rgb * strength;
  }
  gl_FragColor = vec4(c, edge);
}`;
