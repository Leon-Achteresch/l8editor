import * as THREE from "three";
import type { BeforeSubFrame, PictureFrame } from "../types/picture";
import { createBloom } from "./bloom";
import { lensBlurPixels, motionBlurPixels } from "./blur-size";
import { createEnvironmentBaker } from "./environment";
import { createFinish } from "./finish";
import { createPass, createTarget } from "./full-screen";
import { createLighting } from "./lighting";
import { startReading } from "./read-pixels";
import { sampleCount, subFrames } from "./sampling";

const BLOOM_FROM = 1.02;
const BRIGHTEST = "9.";
const ADD = `uniform sampler2D picture; uniform float share; void main() { vec4 c = texture2D(picture, vUv); float peak = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c.rgb * min(1., ${BRIGHTEST} / max(peak, 1e-4)), c.a) * share; }`;

interface Buffers {
  width: number;
  height: number;
  part: THREE.WebGLRenderTarget;
  sum: THREE.WebGLRenderTarget;
  result: THREE.WebGLRenderTarget;
  bloom: ReturnType<typeof createBloom>;
}

export interface Picture {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  beforeSubFrame: BeforeSubFrame[];
  render: (frame: PictureFrame) => () => Promise<ArrayBuffer>;
  lastSamples: () => number;
  dispose: () => void;
}

function createBuffers(width: number, height: number): Buffers {
  return {
    width,
    height,
    part: createTarget(width, height, { depthBuffer: true }),
    sum: createTarget(width, height),
    result: createTarget(width, height, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    bloom: createBloom(width, height),
  };
}

function disposeBuffers(buffers: Buffers) {
  [buffers.part, buffers.sum, buffers.result].forEach((target) => target.dispose());
  buffers.bloom.dispose();
}

export function createPicture(canvas: HTMLCanvasElement | OffscreenCanvas): Picture {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 300);
  const environment = createEnvironmentBaker(renderer);
  const lighting = createLighting(scene);
  const finish = createFinish();
  const add = createPass(ADD, { picture: { value: null as THREE.Texture | null }, share: { value: 1 } }, {
    transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  });
  const beforeSubFrame: BeforeSubFrame[] = [];
  const place = new THREE.Vector3();
  let buffers: Buffers | null = null;
  let samples = 0;

  function sized(width: number, height: number): Buffers {
    if (buffers?.width === width && buffers.height === height) return buffers;
    if (buffers) disposeBuffers(buffers);
    buffers = createBuffers(width, height);
    return buffers;
  }

  function project(frame: PictureFrame, [pixelX, pixelY]: [number, number], [lensX, lensY]: [number, number]) {
    const { focus, shift } = frame.view();
    camera.aspect = frame.width / frame.height;
    camera.updateProjectionMatrix();
    const { elements } = camera.projectionMatrix;
    const aperture = frame.look().aperture;
    const [x, y] = [lensX * aperture, lensY * aperture];
    elements[8] += (pixelX * 2) / frame.width - shift[0] * 2 - (elements[0] * x) / focus;
    elements[9] += (pixelY * 2) / frame.height - shift[1] * 2 - (elements[5] * y) / focus;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    place.copy(camera.position);
    camera.translateX(x);
    camera.translateY(y);
    camera.updateMatrixWorld();
  }

  function moveTo(frame: PictureFrame, time: number) {
    frame.update(time);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
  }

  function countSamples(frame: PictureFrame) {
    const open = frame.look().shutter / frame.fps;
    moveTo(frame, frame.time);
    project(frame, [0, 0], [0, 0]);
    const moved = motionBlurPixels(scene, camera, frame.width, frame.height, () => {
      moveTo(frame, frame.time + open);
      project(frame, [0, 0], [0, 0]);
    });
    const blurred = lensBlurPixels(scene, camera, frame.height, frame.look().aperture, frame.view().focus);
    return sampleCount(frame.samples, Math.max(moved, blurred));
  }

  return {
    renderer,
    scene,
    camera,
    beforeSubFrame,
    lastSamples: () => samples,
    render(frame) {
      const { width, height } = frame;
      const { part, sum, result, bloom } = sized(width, height);
      samples = countSamples(frame);
      moveTo(frame, frame.time);
      const look = frame.look();
      scene.environment = environment.texture(look.environment, frame.tint);
      scene.environmentIntensity = look.reflections;
      lighting.prepare(scene, look, samples);
      renderer.setRenderTarget(sum);
      renderer.clear();
      add.uniforms.picture.value = part.texture;
      add.uniforms.share.value = 1 / samples;
      const gl = renderer.getContext();
      for (const piece of subFrames(samples)) {
        if (samples > 1) moveTo(frame, frame.time + (look.shutter * piece.time) / frame.fps);
        project(frame, piece.pixel, piece.lens);
        const turn = frame.look().turn;
        scene.environmentRotation.y = THREE.MathUtils.degToRad(turn);
        lighting.aim(look, piece);
        renderer.shadowMap.needsUpdate = true;
        beforeSubFrame.forEach((prepare) => prepare({ renderer, scene, camera, seed: piece.seed, width, height }));
        renderer.autoClear = true;
        renderer.setRenderTarget(part);
        renderer.render(scene, camera);
        camera.position.copy(place);
        renderer.autoClear = false;
        add.draw(renderer, sum);
        gl.flush();
      }
      const glow = look.bloom > 0 ? bloom.render(renderer, sum.texture, BLOOM_FROM) : null;
      finish.draw(renderer, result, { picture: sum.texture, glow, overlay: frame.overlay, look, index: frame.index, transparent: frame.transparent });
      return startReading(renderer, result);
    },
    dispose() {
      if (buffers) disposeBuffers(buffers);
      add.dispose();
      finish.dispose();
      environment.dispose();
      lighting.dispose();
      renderer.dispose();
    },
  };
}
