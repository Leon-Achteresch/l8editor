import { DEGREES_PER_PIXEL } from "./space-draft";
import type { Snapshot } from "../../types/editor";
import type { CameraMotion, Point } from "../types/scene";

const DOLLY_PER_PIXEL = 4;
export const CAMERA_KEY_STEP = 5;

export function hasActiveCamera(comp: NonNullable<Snapshot["comp"]>, time: number): boolean {
  return comp.layers.some((layer) => layer.type === "Camera" && layer.switches?.video !== false && layer.in <= time && time < layer.out);
}

function cameraStep(comp: number, gesture: CameraMotion) {
  const [x, y]: Point = [gesture.current[0] - gesture.start[0], gesture.current[1] - gesture.start[1]];
  if (gesture.alt) return { command: "camera.dolly", params: { comp, amount: -y * DOLLY_PER_PIXEL } };
  if (gesture.shift) return { command: "camera.pan", params: { comp, dx: x, dy: y } };
  return { command: "camera.orbit", params: { comp, yaw: -x * DEGREES_PER_PIXEL, pitch: -y * DEGREES_PER_PIXEL } };
}

export function cameraBatch(comp: number, gesture: CameraMotion, hasCamera: boolean, selection: number[]) {
  const steps = [cameraStep(comp, gesture)];
  if (hasCamera) return { label: "Move Camera", steps };
  return { label: "Move Camera", steps: [
    { command: "layer.newCamera", params: { comp, name: "Kamera" } }, ...steps, { command: "layer.select", params: { comp, layers: selection } },
  ] };
}
