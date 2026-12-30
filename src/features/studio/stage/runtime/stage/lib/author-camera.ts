import * as THREE from "three";
import type { StageCameraTrack } from "../../../types/stage-messages";
import { clamp } from "../../motion/lib/interpolate";
import { noise } from "../../motion/lib/noise";
import type { Triple } from "../../render/types/look";
import { strictNames, withDefaults } from "../../scene/lib/names";
import type { AuthorCamera, CameraOptions, FitOptions, OrbitOptions, PathOptions, PlaceOptions, ShakeOptions, Target } from "../types/author-stage";
import type { StageState } from "../types/camera-state";

const UP = new THREE.Vector3(0, 1, 0);
const FIT_STEPS = 26;
const FARTHEST = 200;
const VIEW: Required<CameraOptions> = { target: [0, 1, 0], fov: 30, roll: 0, shift: [0, 0] };

interface CameraContext {
  state: StageState;
  camera: THREE.PerspectiveCamera;
  time: () => number;
  width: number;
  height: number;
  fps: number;
  track: StageCameraTrack | null;
  restBox: (object: THREE.Object3D) => THREE.Box3;
}

export function toPoint(label: string, target: Target): THREE.Vector3 {
  if (Array.isArray(target)) {
    if (target.length === 3 && target.every(Number.isFinite)) return new THREE.Vector3(...target);
  } else if (target instanceof THREE.Vector3) return target.clone();
  else if (target instanceof THREE.Object3D) return new THREE.Box3().setFromObject(target).getCenter(new THREE.Vector3());
  throw new Error(`${label} braucht ein Objekt oder drei Zahlen, etwa [0, 1, 0].`);
}

function finite(label: string, values: Record<string, number>) {
  const wrong = Object.entries(values).find(([, value]) => typeof value !== "number" || !Number.isFinite(value));
  if (wrong) throw new Error(`${label}: ${wrong[0]} ist keine Zahl (${String(wrong[1])}).`);
}

export function createAuthorCamera({ state, camera, time, width, height, fps, track, restBox }: CameraContext): AuthorCamera {
  const aspect = width / height;
  const matrix = new THREE.Matrix4();

  function look(label: string, position: THREE.Vector3, target: THREE.Vector3, { fov, roll, shift }: Pick<Required<CameraOptions>, "fov" | "roll" | "shift">) {
    finite(label, { x: position.x, y: position.y, z: position.z, fov, roll, "shift[0]": shift[0], "shift[1]": shift[1] });
    state.position.copy(position);
    state.target.copy(target);
    state.quaternion.setFromRotationMatrix(matrix.lookAt(position, target, UP));
    if (roll) state.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(roll)));
    state.fov = clamp(fov, 2, 120);
    state.shift = [shift[0], shift[1]];
  }

  function orbit(options?: OrbitOptions) {
    const label = "stage.camera.orbit";
    const { angle, height, distance, target, ...view } = withDefaults(label, { angle: 0, height: 1.4, distance: 9, ...VIEW }, options);
    const center = toPoint(`${label}: target`, target);
    const turn = THREE.MathUtils.degToRad(angle);
    look(label, new THREE.Vector3(center.x + Math.sin(turn) * distance, height, center.z + Math.cos(turn) * distance), center, view);
  }

  function fit(object: THREE.Object3D, options?: FitOptions) {
    const label = "stage.camera.fit";
    if (!(object instanceof THREE.Object3D)) throw new Error(`${label} braucht zuerst das Objekt, das ins Bild soll.`);
    const { angle, tilt, fill, fov, roll, shift } = withDefaults(label, { angle: 0, tilt: 6, fill: 0.72, fov: VIEW.fov, roll: 0, shift: VIEW.shift }, options);
    const box = restBox(object);
    const center = box.getCenter(new THREE.Vector3());
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => new THREE.Vector3(bits & 1 ? box.max.x : box.min.x, bits & 2 ? box.max.y : box.min.y, bits & 4 ? box.max.z : box.min.z).sub(center));
    const [turn, lift] = [THREE.MathUtils.degToRad(angle), THREE.MathUtils.degToRad(tilt)];
    const back = new THREE.Vector3(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
    const right = new THREE.Vector3().crossVectors(UP, back).normalize();
    const up = new THREE.Vector3().crossVectors(back, right);
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * clamp(fill, 0.05, 3);
    const fits = (distance: number) => corners.every((corner) => {
      const depth = distance - corner.dot(back);
      return depth > 0.05 && Math.abs(corner.dot(right)) <= depth * half * aspect && Math.abs(corner.dot(up)) <= depth * half;
    });
    let [near, far] = [0, FARTHEST];
    for (let step = 0; step < FIT_STEPS; step++) {
      const middle = (near + far) / 2;
      if (fits(middle)) far = middle;
      else near = middle;
    }
    look(label, center.clone().addScaledVector(back, far), center, { fov, roll, shift });
  }

  function path(points: Triple[], options?: PathOptions) {
    const label = "stage.camera.path";
    if (!Array.isArray(points) || points.length < 2) throw new Error(`${label} braucht mindestens zwei Punkte, etwa [[0, 1, 9], [3, 2, 6]].`);
    const { progress, target, ...view } = withDefaults(label, { progress: 0, ...VIEW }, options);
    finite(label, { progress });
    const curve = new THREE.CatmullRomCurve3(points.map((point) => toPoint(label, point)), false, "centripetal");
    look(label, curve.getPointAt(clamp(progress)), toPoint(`${label}: target`, target), view);
  }

  function set(options?: PlaceOptions) {
    const label = "stage.camera.set";
    const { position, target, ...view } = withDefaults(label, { position: [0, 1.4, 9] as Triple, ...VIEW }, options);
    look(label, toPoint(`${label}: position`, position), toPoint(`${label}: target`, target), view);
  }

  function shake(options?: ShakeOptions) {
    const { amount, speed, seed } = withDefaults("stage.camera.shake", { amount: 0.03, speed: 1, seed: "kamera" as number | string }, options);
    const at = time() * speed;
    const sway = (channel: number) => (noise(at * 1.3, channel * 7.3, seed) + noise(at * 3.1, channel * 7.3 + 3, seed) * 0.35) * amount;
    const distance = state.position.distanceTo(state.target);
    state.position.add(new THREE.Vector3(sway(1), sway(2), sway(3) * 0.4).applyQuaternion(state.quaternion));
    const turn = new THREE.Euler(sway(4) / Math.max(1, distance) * 0.8, sway(5) / Math.max(1, distance) * 0.8, sway(6) * 0.12);
    state.quaternion.multiply(new THREE.Quaternion().setFromEuler(turn));
  }

  function follow() {
    if (!track || track.position.length === 0) throw new Error("stage.camera.follow braucht eine gelöste Kamera. Beim Aufruf camera: { item, from } angeben.");
    const last = track.position.length - 1;
    const at = clamp(time() * fps, 0, last);
    const [index, next] = [Math.floor(at), Math.min(last, Math.floor(at) + 1)];
    const share = at - index;
    state.position.fromArray(track.position[index]).lerp(new THREE.Vector3().fromArray(track.position[next]), share);
    state.quaternion.fromArray(track.quaternion[index]).slerp(new THREE.Quaternion().fromArray(track.quaternion[next]), share);
    state.fov = track.fov[index] + (track.fov[next] - track.fov[index]) * share;
    state.shift = [0, 0];
    const origin = track.ground ? new THREE.Vector3().fromArray(track.ground.origin) : new THREE.Vector3(0, 0, 0);
    state.target.copy(origin);
  }

  function toScreen(target: Target): [number, number] {
    const view = new THREE.PerspectiveCamera(state.fov, aspect);
    view.position.copy(state.position);
    view.quaternion.copy(state.quaternion);
    view.updateMatrixWorld();
    const point = toPoint("stage.camera.toScreen", target).project(view);
    return [((point.x + 1) / 2 + state.shift[0]) * width, ((1 - point.y) / 2 - state.shift[1]) * height];
  }

  return strictNames({ orbit, fit, path, set, shake, follow, toScreen, object: camera }, "stage.camera");
}
