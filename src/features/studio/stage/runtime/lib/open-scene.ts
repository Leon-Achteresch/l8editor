import * as THREE from "three";
import { createFontLibrary } from "../html/lib/font-library";
import { createHtmlSurface } from "../html/lib/html-surface";
import type { HtmlSurface, Markup } from "../html/types/html-surface";
import { createKit } from "../kit/lib/create-kit";
import type { KitContext, LiveSource } from "../kit/types/kit-context";
import { describeLayout } from "../layout/lib/describe-layout";
import { motion } from "../motion/motion";
import { createPicture } from "../render/lib/picture";
import type { Ground } from "../render/types/ground";
import type { PictureFrame } from "../render/types/picture";
import { compileScene } from "../scene/lib/compile-scene";
import { fixClock } from "../scene/lib/fixed-clock";
import { forwardConsole } from "../scene/lib/forward-console";
import { strictNames } from "../scene/lib/names";
import { rememberRestState } from "../scene/lib/rest-state";
import { castFromBothSides } from "../scene/lib/settle-scene";
import type { SceneUpdate } from "../scene/types/scene-function";
import { renderSound } from "../sound/lib/create-score";
import type { SoundScore } from "../sound/types/sound";
import { createAuthorCamera } from "../stage/lib/author-camera";
import { createAuthorStage } from "../stage/lib/author-stage";
import { applyCamera, cameraView, copyState, createStageState } from "../stage/lib/stage-state";
import type { OpenScene } from "../types/stage-scene";
import { createBackground } from "./background";
import { createMediaLibrary } from "./media-library";

const SCREEN_DETAIL = 1.9;
const MAX_SCREEN_SCALE = 3;
const WRONG_RESULT = "Die Szene muss eine Funktion je Bild zurückgeben: return (t) => { … }; oder nichts, wenn sich nichts bewegt.";

const strictMotion = strictNames({ ...motion, ease: strictNames(motion.ease, "motion.ease") }, "motion");

export const openScene: OpenScene = async (job, log) => {
  const sceneConsole = forwardConsole(console, log);
  const clock = fixClock(globalThis);
  const canvas = document.createElement("canvas");
  const picture = createPicture(canvas);
  const { scene, camera, renderer } = picture;
  const fonts = createFontLibrary(job.fonts);
  const library = createMediaLibrary(job.media);
  const state = createStageState();
  const settled = createStageState();
  const overlays: Markup[] = [];
  const composers: ((audio: SoundScore) => void)[] = [];
  const surfaces: HtmlSurface[] = [];
  const live: LiveSource[] = [];
  const grounds: Ground[] = [];
  const background = createBackground();
  const restBoxes = new WeakMap<THREE.Object3D, THREE.Box3>();
  let now = 0;
  let settingUp = true;

  const createSurface = (label: string, width: number, height: number, markup: Markup) => {
    const surface = createHtmlSurface({ label, width, height, markup, overlay: false, fonts, embed: library.embed });
    surfaces.push(surface);
    return surface;
  };
  const restBox = (object: THREE.Object3D) => {
    const known = restBoxes.get(object);
    if (known) return known;
    object.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object, true);
    restBoxes.set(object, box);
    return box;
  };
  const context: KitContext = { fonts, media: library.media, scene, height: job.height, transparent: job.transparent, track: job.camera, grounds, live, createSurface };
  const authorCamera = createAuthorCamera({ state, camera, time: () => now, width: job.width, height: job.height, fps: job.fps, track: job.camera, restBox: (object) => (settingUp ? new THREE.Box3().setFromObject(object, true) : restBox(object)) });
  authorCamera.orbit();
  const stage = createAuthorStage({ state, scene, camera: authorCamera, overlays, composers, isSettingUp: () => settingUp });
  const run = await compileScene(job.code, sceneConsole);
  const { width, height, fps, duration } = job;
  const result = await run({ THREE, stage, kit: createKit(context), motion: strictMotion, media: library.media, width, height, fps, duration });
  if (result !== undefined && result !== null && typeof result !== "function") throw new Error(WRONG_RESULT);
  const change = (result ?? (() => undefined)) as SceneUpdate;

  castFromBothSides(scene);
  scene.updateMatrixWorld(true);
  const restore = rememberRestState(scene);
  copyState(state, settled);
  settingUp = false;
  grounds.forEach((ground) => picture.beforeSubFrame.push(ground.beforeSubFrame));
  scene.children.filter((child) => !(child as THREE.Light).isLight).forEach(restBox);
  const overlay = overlays.length === 0 ? null : createHtmlSurface({
    label: "stage.html", width, height, overlay: true, fonts, embed: library.embed,
    markup: (time) => overlays.map((markup) => (typeof markup === "function" ? markup(time) : markup)).join(""),
  });

  const update = (time: number) => {
    now = time;
    restore();
    copyState(settled, state);
    clock.reseed();
    change(time);
    applyCamera(state, camera);
    scene.background = background(state.look.background, job.transparent);
    grounds.forEach((ground) => ground.useEnvironment(state.look.environment));
  };
  const sounds = () => renderSound(composers, duration);

  return {
    frames: Math.max(1, Math.round(duration * fps)),
    hasSound: composers.length > 0,
    sound: async () => sounds(),
    async frame(index, outWidth, outHeight) {
      const time = index / fps;
      update(time);
      scene.updateMatrixWorld();
      const middle = time + state.look.shutter / fps / 2;
      const scale = outWidth / width;
      const screenScale = (surface: HtmlSurface) => Math.min(MAX_SCREEN_SCALE, Math.max(1, (outHeight * SCREEN_DETAIL) / surface.height));
      await Promise.all([
        ...surfaces.map((surface) => surface.prepare(middle, screenScale(surface))),
        ...live.map((source) => source.prepare(time)),
        ...(overlay ? [overlay.prepare(time, scale)] : []),
      ]);
      const frame: PictureFrame = {
        index, width: outWidth, height: outHeight, time, fps, update, overlay: overlay?.texture ?? null, look: () => state.look, view: () => cameraView(state),
        tint: grounds.find((ground) => ground.tint)?.tint ?? null, transparent: job.transparent, samples: job.samples,
      };
      return picture.render(frame);
    },
    async layout(index) {
      const time = index / fps;
      update(time);
      scene.updateMatrixWorld();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] -= state.shift[0] * 2;
      camera.projectionMatrix.elements[9] -= state.shift[1] * 2;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
      const markup = overlay ? [await library.embed(overlay.markup(time))] : [];
      return describeLayout({ scene, camera, renderer, width, height }, markup);
    },
  };
};
