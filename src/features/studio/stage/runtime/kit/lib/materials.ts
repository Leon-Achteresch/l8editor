import * as THREE from "three";
import { checkColor } from "../../render/lib/look";
import { strictNames } from "../../scene/lib/names";
import type { MaterialFactory, MaterialName, MaterialOptions } from "../types/kit";
import { addDetail, type DetailKind } from "./material-detail";

const COLOR_NAMES = new Set(["color", "emissive", "sheenColor", "attenuationColor", "specularColor"]);
const NEON_POWER = 2.2;

interface Recipe {
  options: THREE.MeshPhysicalMaterialParameters;
  detail?: DetailKind;
}

const RECIPES: Record<MaterialName, Recipe> = {
  clay: { options: { color: "#f1ede6", roughness: 0.7, sheen: 0.25, sheenRoughness: 0.6, sheenColor: "#ffffff" }, detail: "clay" },
  satin: { options: { color: "#5b6cff", roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.16 } },
  gloss: { options: { color: "#e8452e", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 } },
  chrome: { options: { color: "#f3f5f8", metalness: 1, roughness: 0.06 } },
  brushed: { options: { color: "#c9ccd1", metalness: 1, roughness: 0.34 }, detail: "brushed" },
  gold: { options: { color: "#ffd07a", metalness: 1, roughness: 0.2 } },
  glass: { options: { color: "#ffffff", roughness: 0.03, transmission: 1, thickness: 0.7, ior: 1.46, dispersion: 1.5, attenuationColor: "#d5e6ff", attenuationDistance: 5 } },
  frosted: { options: { color: "#ffffff", roughness: 0.42, transmission: 1, thickness: 0.6, ior: 1.4, attenuationColor: "#eef4ff", attenuationDistance: 4, clearcoat: 0.6, clearcoatRoughness: 0.12 } },
  neon: { options: { color: "#ff4d8d", roughness: 1 } },
  paper: { options: { color: "#f7f3ec", roughness: 0.95, specularIntensity: 0.35 }, detail: "paper" },
  wood: { options: { color: "#c99763", roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.45 }, detail: "wood" },
  fabric: { options: { color: "#6a7fb5", roughness: 0.92, sheen: 1, sheenRoughness: 0.45, sheenColor: "#dfe6ff", specularIntensity: 0.2 }, detail: "fabric" },
  screen: { options: { color: "#050608", roughness: 0.16, specularIntensity: 0.55, emissive: "#ffffff", emissiveIntensity: 1, envMapIntensity: 0.55 } },
};

const known = new THREE.MeshPhysicalMaterial();

function checkOptions(name: string, options: MaterialOptions) {
  for (const [key, value] of Object.entries(options)) {
    if (key !== "detail" && !(key in known)) throw new Error(`kit.material.${name} kennt "${key}" nicht. Häufig: color, roughness, metalness, clearcoat, transmission, thickness, emissive, emissiveIntensity, opacity, detail.`);
    if (COLOR_NAMES.has(key) && typeof value === "string") checkColor(`kit.material.${name}: ${key}`, value);
  }
}

function neon({ color = "#ff4d8d", emissiveIntensity = NEON_POWER, ...rest }: THREE.MeshPhysicalMaterialParameters) {
  return new THREE.MeshPhysicalMaterial({ ...rest, color: "#000000", specularIntensity: 0, emissive: color, emissiveIntensity });
}

function factory(name: MaterialName): MaterialFactory {
  const { options: defaults, detail: kind } = RECIPES[name];
  return (options = {}) => {
    checkOptions(name, options);
    const { detail = 1, ...given } = options;
    const all = { ...defaults, ...given };
    if (given.opacity !== undefined && given.opacity < 1) all.transparent ??= true;
    const material = name === "neon" ? neon(all) : new THREE.MeshPhysicalMaterial(all);
    material.name = name;
    return kind && detail > 0 ? addDetail(material, kind, detail) : material;
  };
}

export const materials = strictNames(
  Object.fromEntries((Object.keys(RECIPES) as MaterialName[]).map((name) => [name, factory(name)])) as Record<MaterialName, MaterialFactory>,
  "kit.material",
);
