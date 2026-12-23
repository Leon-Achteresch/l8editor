import type { PropertyGroup, PropertyValue } from "@/editor/inspector/types/properties";
import type { GuideProperty } from "../types/guide";
import type { GuideRun, GuideWorld, LayerRef } from "../types/guide-run";
import { propertyPath } from "./guide-anchors";

export const KEY_TOLERANCE = 0.3;
const TIME_TOLERANCE = 0.25;
const START_TOLERANCE = 0.05;
const POSITION_TOLERANCE = 0.08;
const VALUE_TOLERANCE = 8;
const ORIGIN_SHARE = 4;
const EXACT = 0.01;
const ROUNDING = 1;

export function guideLayer(world: GuideWorld, run: LayerRef) {
  return world.comp?.layers.find((layer) => layer.id === run.layer) ?? null;
}

export function isLayerGone(run: GuideRun, world: GuideWorld) {
  const { kind } = run.guide.steps[run.index].done;
  return run.layer !== null && world.comp !== null && !guideLayer(world, run) && kind !== "comp" && kind !== "addLayer";
}

export function layerTree(world: GuideWorld, run: LayerRef): PropertyGroup | null {
  return run.layer !== null && world.selected[0] === run.layer ? world.tree : null;
}

export function findProperty(tree: PropertyGroup | null, path: string): PropertyValue | null {
  for (const node of tree?.children ?? []) {
    const match = "children" in node ? findProperty(node, path) : node.path === path ? node : null;
    if (match) return match;
  }
  return null;
}

export function guideProperty(world: GuideWorld, run: LayerRef, property: GuideProperty) {
  return findProperty(layerTree(world, run), propertyPath(property));
}

export function numbers(value: unknown): number[] {
  return (Array.isArray(value) ? value : [value]).filter((part): part is number => typeof part === "number");
}

export function textOf(property: PropertyValue | null): string | null {
  return typeof property?.value === "string" ? property.value : null;
}

function tolerance(limit: number, wanted: number, origin: number | undefined) {
  return origin === undefined ? limit : Math.min(limit, Math.abs(wanted - origin) / ORIGIN_SHARE);
}

function valueTolerance(limit: number, wanted: number, origin: number | undefined) {
  const stays = origin !== undefined && Math.abs(wanted - origin) < ROUNDING;
  return stays ? limit : EXACT + tolerance(limit, wanted, origin);
}

export function atTime(time: number, wanted: number, origin?: number) {
  return Math.abs(time - wanted) <= Math.max(START_TOLERANCE, wanted === 0 ? 0 : tolerance(TIME_TOLERANCE, wanted, origin));
}

export function atKeyTime(time: number, wanted: number) {
  return Math.abs(time - wanted) <= (wanted === 0 ? KEY_TOLERANCE : Math.min(KEY_TOLERANCE, wanted / 2));
}

function nearPosition(actual: number, wanted: number, size: number, origin: number | undefined) {
  if (wanted < 0) return actual <= wanted / 2;
  if (wanted > size) return actual >= (wanted + size) / 2;
  return Math.abs(actual - wanted) <= valueTolerance(size * POSITION_TOLERANCE, wanted, origin);
}

export function matchesValue(property: GuideProperty, actual: number[], wanted: number[], size: { width: number; height: number }, origin: number[] | null = null) {
  return wanted.slice(0, 2).every((part, axis) => {
    const found = actual[axis];
    if (found === undefined) return false;
    return property === "position" ? nearPosition(found, part, axis === 0 ? size.width : size.height, origin?.[axis])
      : Math.abs(found - part) <= valueTolerance(VALUE_TOLERANCE, part, origin?.[axis]);
  });
}
