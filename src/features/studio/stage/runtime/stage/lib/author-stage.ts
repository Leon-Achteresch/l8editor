import * as THREE from "three";
import type { Markup } from "../../html/types/html-surface";
import { mergeLook } from "../../render/lib/look";
import type { Look } from "../../render/types/look";
import { strictNames } from "../../scene/lib/names";
import type { SoundScore } from "../../sound/types/sound";
import type { AuthorCamera, AuthorStage, Target } from "../types/author-stage";
import type { StageState } from "../types/camera-state";
import { toPoint } from "./author-camera";

interface StageContext {
  state: StageState;
  scene: THREE.Scene;
  camera: AuthorCamera;
  overlays: Markup[];
  composers: ((audio: SoundScore) => void)[];
  isSettingUp: () => boolean;
}

export function createAuthorStage({ state, scene, camera, overlays, composers, isSettingUp }: StageContext): AuthorStage {
  const onlyInSetup = (name: string) => {
    if (!isSettingUp()) throw new Error(`stage.${name} gehört in den Aufbau der Szene, nicht in die Funktion je Bild.`);
  };
  return strictNames({
    scene,
    camera,
    look(options: Partial<Look>) { state.look = mergeLook(state.look, options); },
    add<T extends THREE.Object3D>(...objects: T[]) {
      onlyInSetup("add");
      for (const object of objects) {
        if (object instanceof THREE.Object3D) { scene.add(object); continue; }
        const waiting = object && typeof (object as { then?: unknown }).then === "function";
        throw new Error(waiting ? "stage.add hat ein Versprechen bekommen: await vor kit.text, kit.svg, kit.image, kit.video oder kit.model fehlt." : "stage.add nimmt nur 3D-Objekte, etwa aus kit oder new THREE.Mesh(…).");
      }
      return objects[0];
    },
    focus(target: Target | number | null) {
      state.focus = target === null || typeof target === "number" || target instanceof THREE.Object3D ? target : toPoint("stage.focus", target);
    },
    html(markup: Markup) {
      onlyInSetup("html");
      if (typeof markup !== "string" && typeof markup !== "function") throw new Error("stage.html braucht HTML als Text oder eine Funktion (t) => `<div>…</div>`.");
      overlays.push(markup);
    },
    sound(compose: (audio: SoundScore) => void) {
      onlyInSetup("sound");
      if (typeof compose !== "function") throw new Error("stage.sound braucht eine Funktion: stage.sound((audio) => { audio.whoosh(0.2); }).");
      composers.push(compose);
    },
  }, "stage");
}
