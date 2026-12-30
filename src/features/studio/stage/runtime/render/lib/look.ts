import { pick, withDefaults } from "../../scene/lib/names";
import type { EnvironmentName, Look } from "../types/look";
import { ENVIRONMENTS } from "./environment-presets";

const GENERAL = { exposure: 1, turn: 0, aperture: 0, shutter: 0.5, grain: 0.012, contrast: 1, saturation: 1 };
const COLOR = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+|(?:rgb|hsl)a?\([^)]*\))$/i;
const LIMITS: Partial<Record<keyof Look, [number, number]>> = {
  exposure: [0, 8], light: [0, 8], sky: [0, 8], reflections: [0, 8], turn: [-36000, 36000], keySize: [0, 6], aperture: [0, 1], shutter: [0, 1],
  bloom: [0, 4], grain: [0, 0.3], vignette: [0, 1], contrast: [0.2, 3], saturation: [0, 3],
};

export function presetLook(name: EnvironmentName): Look {
  return { environment: name, ...GENERAL, ...pick("Die Umgebung", ENVIRONMENTS, name).look };
}

export function checkColor(label: string, color: unknown): string {
  if (typeof color === "string" && COLOR.test(color)) return color;
  throw new Error(`${label} braucht eine Farbe wie "#d8452e", bekommen: ${JSON.stringify(color)}.`);
}

function checkNumber(name: string, value: unknown, [low, high]: [number, number]) {
  if (typeof value === "number" && value >= low && value <= high) return;
  throw new Error(`stage.look: ${name} braucht eine Zahl von ${low} bis ${high}, bekommen: ${JSON.stringify(value)}.`);
}

export function mergeLook(current: Look, given: Partial<Look>): Look {
  const base = given.environment && given.environment !== current.environment ? presetLook(given.environment) : current;
  const look = withDefaults("stage.look", base, given);
  for (const [name, limits] of Object.entries(LIMITS)) checkNumber(name, look[name as keyof Look], limits);
  if (look.background !== null) [look.background].flat().forEach((color) => checkColor("stage.look: background", color));
  checkColor("stage.look: keyColor", look.keyColor);
  if (!Array.isArray(look.keyFrom) || look.keyFrom.length !== 3 || look.keyFrom.some((value) => !Number.isFinite(value))) throw new Error("stage.look: keyFrom braucht drei Zahlen, etwa [-4, 7, 5].");
  return look;
}
