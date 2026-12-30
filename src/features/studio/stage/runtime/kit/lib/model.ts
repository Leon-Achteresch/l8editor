import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { StageMedia } from "../../../types/stage-messages";
import { withDefaults } from "../../scene/lib/names";
import type { ModelOptions } from "../types/kit";
import { describe } from "./describe";
import { checkMedia } from "./media-texture";

export async function createModel(source: StageMedia, options?: ModelOptions): Promise<THREE.Group> {
  const media = checkMedia("kit.model", source, ["model"]);
  const { height, size, material, name } = withDefaults("kit.model", { height: null as number | null, size: 2.5, material: null as THREE.Material | null, name: `Modell ${media.name}` }, options);
  const response = await fetch(media.url);
  if (!response.ok) throw new Error(`Das Modell "${media.name}" lässt sich nicht laden.`);
  const data = await response.arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(data, "").catch((error: unknown) => {
    throw new Error(`Das Modell "${media.name}" lässt sich nicht lesen: ${error instanceof Error ? error.message : String(error)}`);
  });
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (material) mesh.material = material;
  });
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene, true);
  if (box.isEmpty()) throw new Error(`Das Modell "${media.name}" enthält keine sichtbare Form.`);
  const extent = box.getSize(new THREE.Vector3());
  const scale = height ? height / extent.y : size / Math.max(extent.x, extent.y, extent.z);
  const inner = new THREE.Group();
  scene.position.sub(box.getCenter(new THREE.Vector3()));
  inner.scale.setScalar(scale);
  inner.add(scene);
  return describe(new THREE.Group(), "Modell", name).add(inner);
}
