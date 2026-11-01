import type { PropertyContext, PropertyGroup, PropertyValue } from "../../types/properties";
import type { MotionPreset } from "../types/motion-preset";

const INTRO_DURATION = 0.6;
const RISE_DISTANCE = 48;

function findProperty(tree: PropertyGroup, path: string): PropertyValue | undefined {
  for (const node of tree.children) {
    if ("children" in node) {
      const match = findProperty(node, path);
      if (match) return match;
    } else if (node.path === path) return node;
  }
}

export function motionPresetBatch(preset: MotionPreset, tree: PropertyGroup, context: PropertyContext) {
  const opacity = findProperty(tree, "transform/opacity");
  const position = preset === "rise" ? findProperty(tree, "transform/position") : undefined;
  if (!opacity || typeof opacity.value !== "number" || !Number.isFinite(opacity.value)) throw new Error("Für diese Ebene ist keine Deckkraft verfügbar.");
  const properties = position ? [opacity, position] : [opacity];
  if (properties.some((property) => property.keys.length || property.expression)) throw new Error("Vorhandene Keyframes und Expressions bleiben erhalten. Wähle eine unanimierte Ebene.");
  const targetPosition = position?.value;
  if (preset === "rise" && (!position || !Array.isArray(targetPosition) || targetPosition.length < 2 || !targetPosition.every((value: unknown) => typeof value === "number" && Number.isFinite(value)))) throw new Error("Für diese Ebene ist keine Position verfügbar.");
  const lastFrame = (Math.ceil(context.duration * context.frameRate) - 1) / context.frameRate;
  const end = Math.min(context.time + INTRO_DURATION, lastFrame);
  if (context.time < 0 || end - context.time < 1 / context.frameRate - 1e-7) throw new Error("Setze den Abspielkopf mindestens einen Frame vor das Ende.");
  const base = { comp: context.comp, layer: context.layer, timeBase: "comp" };
  const steps: { command: string; params: Record<string, unknown> }[] = [
    { command: "prop.addKey", params: { ...base, path: opacity.path, time: context.time, value: 0 } },
    { command: "prop.addKey", params: { ...base, path: opacity.path, time: end, value: opacity.value } },
  ];
  if (position && Array.isArray(targetPosition)) {
    const from = targetPosition.map((value: number, index: number) => index === 1 ? value + RISE_DISTANCE : value);
    steps.push(
      { command: "prop.addKey", params: { ...base, path: position.path, time: context.time, value: from } },
      { command: "prop.addKey", params: { ...base, path: position.path, time: end, value: targetPosition } },
    );
  }
  steps.push(
    { command: "keys.select", params: { comp: context.comp, timeBase: "comp", keys: properties.flatMap((property) => [context.time, end].map((time) => ({ layer: context.layer, prop: property.path, time }))) } },
    { command: "keys.easyEase", params: {} },
  );
  return { label: preset === "rise" ? "Von unten einblenden" : "Einblenden", steps };
}
