import type { Color, Material, Mesh, Object3D } from "three";

const MATERIAL_NUMBERS = ["opacity", "roughness", "metalness", "emissiveIntensity", "transmission", "clearcoat", "envMapIntensity"] as const;
const MATERIAL_COLORS = ["color", "emissive"] as const;

type Restore = () => void;
type LooseMaterial = Material & Partial<Record<(typeof MATERIAL_NUMBERS)[number], number>> & Partial<Record<(typeof MATERIAL_COLORS)[number], Color>>;

function restoreObject(object: Object3D): Restore {
  const position = object.position.clone();
  const quaternion = object.quaternion.clone();
  const scale = object.scale.clone();
  const { visible } = object;
  return () => {
    object.position.copy(position);
    object.quaternion.copy(quaternion);
    object.scale.copy(scale);
    object.visible = visible;
  };
}

function restoreMaterial(material: LooseMaterial): Restore {
  const numbers = MATERIAL_NUMBERS.flatMap((name) => (typeof material[name] === "number" ? [[name, material[name]] as const] : []));
  const colors = MATERIAL_COLORS.flatMap((name) => (material[name] ? [[material[name], material[name].clone()] as const] : []));
  return () => {
    for (const [name, value] of numbers) material[name] = value;
    for (const [color, value] of colors) color.copy(value);
  };
}

export function rememberRestState(root: Object3D): Restore {
  const restores: Restore[] = [];
  const materials = new Set<Material>();
  root.traverse((object) => {
    restores.push(restoreObject(object));
    const { material } = object as Mesh;
    if (material) [material].flat().forEach((entry) => materials.add(entry));
  });
  materials.forEach((material) => restores.push(restoreMaterial(material as LooseMaterial)));
  return () => restores.forEach((restore) => restore());
}
