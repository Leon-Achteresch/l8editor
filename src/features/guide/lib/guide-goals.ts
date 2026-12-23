import { keyCompTime } from "@/editor/inspector/lib/key-time";
import { propertyTexts } from "@/editor/inspector/lib/property-texts";
import type { PropertyValue } from "@/editor/inspector/types/properties";
import type { GuideGoal, GuideLayerKind, GuidePreset, GuideProperty } from "../types/guide";
import type { GoalContext, GuideWorld, LayerRef } from "../types/guide-run";
import { propertyPath } from "./guide-anchors";
import { atKeyTime, atTime, guideLayer, guideProperty, KEY_TOLERANCE, layerTree, matchesValue, numbers, textOf } from "./guide-values";

const LAYER_TYPES: Record<GuideLayerKind, readonly string[]> = {
  text: ["Text"], solid: ["Solid"], shape: ["Shape"], media: ["Footage", "Composition", "Audio"],
};
const PRESET_PROPERTIES: Record<GuidePreset, readonly GuideProperty[]> = {
  fade: ["opacity"], rise: ["opacity", "position"], slide: ["position"], pop: ["opacity", "scale"],
};
const LASTING = new Set<GuideGoal["kind"]>(["comp", "addLayer", "keyframe", "preset", "effect", "timing"]);

export function isLasting(goal: GuideGoal) {
  return LASTING.has(goal.kind);
}

export function isAlreadyAnimated(goal: GuideGoal, world: GuideWorld, run: LayerRef) {
  return goal.kind === "preset" && PRESET_PROPERTIES[goal.preset].some((name) => {
    const property = guideProperty(world, run, name);
    return property !== null && (property.keys.length > 0 || property.expression !== undefined);
  });
}

export function newLayer(world: GuideWorld, known: number[], kind: GuideLayerKind) {
  return world.comp?.layers.find((layer) => !known.includes(layer.id) && LAYER_TYPES[kind].includes(layer.type)) ?? null;
}

function fades(opacity: PropertyValue, direction: "in" | "out") {
  const values = opacity.keys.map((key) => numbers(key.value)[0] ?? 0);
  return values.some((value, index) => index > 0 && (direction === "in" ? value > values[index - 1] : value < values[index - 1]));
}

function keyframeSet(goal: Extract<GuideGoal, { kind: "keyframe" }>, world: GuideWorld, run: GoalContext) {
  const property = guideProperty(world, run, goal.property);
  const layer = guideLayer(world, run);
  if (!property || !layer || !world.comp) return null;
  const { comp } = world;
  return property.keys.some((key) => atKeyTime(keyCompTime(key.time, layer), goal.at)
    && matchesValue(goal.property, numbers(key.value), goal.value, comp, run.origin?.value));
}

export function goalMet(goal: GuideGoal, world: GuideWorld, run: GoalContext): boolean | null {
  const { comp } = world;
  if (goal.kind === "comp") {
    return comp !== null && [[goal.width, comp.width], [goal.height, comp.height], [goal.duration, comp.duration]]
      .every(([wanted, found]) => wanted === undefined || found === undefined || Math.abs(wanted - found) < 0.05);
  }
  if (!comp) return false;
  switch (goal.kind) {
    case "addLayer": return newLayer(world, run.known, goal.layer) !== null;
    case "select": return run.layer !== null && world.selected[0] === run.layer;
    case "time": return atTime(world.time, goal.at, run.origin?.time);
    case "play": return world.playing;
    case "open": return world.opened === goal.anchor;
    case "export": return world.exporting;
    case "keyframe": return keyframeSet(goal, world, run);
    case "value": {
      const property = guideProperty(world, run, goal.property);
      return property && matchesValue(goal.property, numbers(property.value), goal.value, comp, run.origin?.value);
    }
    case "text": {
      const text = textOf(guideProperty(world, run, "text"));
      return text === null ? null : text.trim() !== "" && (text === goal.text || (typeof run.origin?.text === "string" && text !== run.origin.text));
    }
    case "effect": {
      const effects = layerTree(world, run)?.children.find((node) => node.path === "effects");
      if (!layerTree(world, run)) return null;
      return Boolean(effects && "children" in effects && effects.children.some((node) => node.name.toLowerCase().startsWith((propertyTexts()?.germanEffectName(goal.effect) ?? goal.effect).toLowerCase())));
    }
    case "preset": {
      const properties = PRESET_PROPERTIES[goal.preset].map((name) => guideProperty(world, run, name));
      if (!properties.every((property) => property !== null)) return null;
      return properties.every((property) => property.keys.length >= 2 && (property.path !== propertyPath("opacity") || fades(property, goal.direction)));
    }
    case "timing": {
      const layer = guideLayer(world, run);
      return layer && [[goal.start, layer.in], [goal.end, layer.out]].every(([wanted, found]) => wanted === undefined || found === undefined || Math.abs(wanted - found) <= KEY_TOLERANCE);
    }
  }
}
