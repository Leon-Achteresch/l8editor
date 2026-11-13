import type { PropertyContext, PropertyGroup, PropertyValue } from "../../inspector/types/properties";
import type { MotionPreset, MotionPresetOptions } from "../types/motion-preset";
import { DEFAULT_MOTION_OPTIONS, MOTION_DISTANCE, MOTION_START_SCALE, QUICK_MOTION_PRESETS } from "./motion-preset-definitions";

function findProperty(tree: PropertyGroup, path: string): PropertyValue | undefined {
  for (const node of tree.children) {
    if ("children" in node) {
      const match = findProperty(node, path);
      if (match) return match;
    } else if (node.path === path) return node;
  }
}

function numericVector(property: PropertyValue | undefined, label: string): number[] {
  const value = property?.value;
  if (!Array.isArray(value) || value.length < 2 || !value.every((item: unknown) => typeof item === "number" && Number.isFinite(item))) {
    throw new Error(`Für diese Ebene ist keine ${label} verfügbar.`);
  }
  return value;
}

export function motionPresetBatch(preset: MotionPreset, tree: PropertyGroup, context: PropertyContext, options: MotionPresetOptions = DEFAULT_MOTION_OPTIONS) {
  const opacity = findProperty(tree, "transform/opacity");
  if (!opacity || typeof opacity.value !== "number" || !Number.isFinite(opacity.value)) throw new Error("Für diese Ebene ist keine Deckkraft verfügbar.");
  const position = preset === "rise" || preset === "slide" ? findProperty(tree, "transform/position") : undefined;
  const scale = preset === "pop" ? findProperty(tree, "transform/scale") : undefined;
  const properties = [opacity, ...(position ? [position] : []), ...(scale ? [scale] : [])];
  if (properties.some((property) => property.keys.length || property.expression)) throw new Error("Vorhandene Keyframes und Expressions bleiben erhalten. Wähle eine unanimierte Ebene.");
  if (preset === "rise" || preset === "slide") numericVector(position, "Position");
  if (preset === "pop") numericVector(scale, "Skalierung");
  if (!Number.isFinite(options.duration) || options.duration <= 0 || !Number.isFinite(context.frameRate) || context.frameRate <= 0 || !Number.isFinite(context.duration) || !Number.isFinite(context.time)) {
    throw new Error("Animationsdauer und Kompositionszeit müssen gültig sein.");
  }
  const lastFrame = (Math.ceil(context.duration * context.frameRate) - 1) / context.frameRate;
  const end = Math.min(context.time + options.duration, lastFrame);
  if (context.time < 0 || end - context.time < 1 / context.frameRate - 1e-7) throw new Error("Setze den Abspielkopf mindestens einen Frame vor das Ende.");
  const base = { comp: context.comp, layer: context.layer, timeBase: "comp" };
  const steps: { command: string; params: Record<string, unknown> }[] = [];
  const addKeys = (property: PropertyValue, hidden: unknown, visible: unknown) => {
    const values = options.direction === "in" ? [hidden, visible] : [visible, hidden];
    steps.push(...[context.time, end].map((time, index) => ({ command: "prop.addKey", params: { ...base, path: property.path, time, value: values[index] } })));
  };
  addKeys(opacity, 0, opacity.value);
  if (position) {
    const target = numericVector(position, "Position");
    const axis = preset === "rise" ? 1 : 0;
    const offset = preset === "rise" ? MOTION_DISTANCE : -MOTION_DISTANCE;
    addKeys(position, target.map((value, index) => index === axis ? value + offset : value), target);
  }
  if (scale) {
    const target = numericVector(scale, "Skalierung");
    addKeys(scale, target.map((value) => value * MOTION_START_SCALE), target);
  }
  steps.push(
    { command: "keys.select", params: { comp: context.comp, timeBase: "comp", keys: properties.flatMap((property) => [context.time, end].map((time) => ({ layer: context.layer, prop: property.path, time }))) } },
    { command: "keys.easyEase", params: {} },
  );
  const name = QUICK_MOTION_PRESETS.find((item) => item.id === preset)?.name ?? preset;
  return { label: `${name} · ${options.direction === "in" ? "Einblenden" : "Ausblenden"}`, steps };
}
