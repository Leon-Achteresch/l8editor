import { keyCompTime } from "./key-time";
import { parsePathDraft } from "./path-input";
import { parseGradientDraft } from "./gradient";
import { textDocumentSchema } from "./text-document";
import { propertyTexts } from "./property-texts";
import { displayedNumber, exactNumber } from "@/lib/displayed-number";
import { z } from "zod";
import type { PropertyContext, PropertyGroup, PropertyNode, PropertyValue } from "../types/properties";

function withLabel<T extends { path: string; name: string }>(node: T): T {
  return { ...node, name: propertyTexts()?.propertyLabel(node.path, node.name) ?? node.name };
}

const ROUNDED_TYPES: ReadonlySet<string> = new Set(["scalar", "vec2", "vec3", "color"]);

const keySchema = z.object({ time: z.number().finite(), value: z.unknown(), in: z.string(), out: z.string() });
const propertyValueSchema: z.ZodType<PropertyValue> = z.object({
  path: z.string(), uid: z.number(), name: z.string(), type: z.string(), value: z.unknown(),
  evaluated: z.unknown().optional(), document: z.unknown().optional(),
  keys: z.array(keySchema).default([]), expression: z.string().optional(),
  options: z.array(z.object({ value: z.number(), label: z.string() })).optional(),
}).transform((property) => ({
  ...withLabel(property),
  options: property.options?.map(({ value, label }) => ({ value, label: propertyTexts()?.optionLabel(property.path, label) ?? label })),
}));
const propertyNodeSchema: z.ZodType<PropertyNode> = z.lazy(() => z.union([propertyValueSchema, propertyGroupSchema]));
export const propertyGroupSchema: z.ZodType<PropertyGroup> = z.object({
  path: z.string(), uid: z.number(), name: z.string(), effect: z.string().optional(), children: z.array(propertyNodeSchema),
}).transform(({ effect, ...group }) => effect ? { ...group, name: propertyTexts()?.effectGroupLabel(effect, group.name) ?? group.name } : withLabel(group));
export const layerPropertiesSchema = z.object({ properties: propertyGroupSchema });

export function propertyToDraft(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value) ?? "null";
}

export function propertyDraft(property: PropertyValue): string {
  if (ROUNDED_TYPES.has(property.type)) return JSON.stringify(property.value, (_key, value: unknown) => typeof value === "number" ? displayedNumber(value) : value) ?? "null";
  return propertyToDraft(property.type === "text" && property.document !== undefined ? property.document : property.value);
}

export function parsePropertyDraft(property: PropertyValue, draft: string): unknown {
  if (property.type === "string" || (property.type === "text" && property.document === undefined)) return draft;
  const value: unknown = JSON.parse(draft);
  const exactPart = (part: number, index: number) => exactNumber(Array.isArray(property.value) ? property.value[index] : undefined, part);
  switch (property.type) {
    case "path": return parsePathDraft(draft);
    case "gradient": return parseGradientDraft(draft);
    case "text": return textDocumentSchema.parse(value);
    case "scalar": return exactNumber(property.value, z.number().finite().parse(value));
    case "enum": return z.number().int().nonnegative().parse(value);
    case "bool": return z.boolean().parse(value);
    case "vec2": return z.array(z.number().finite()).length(2).parse(value).map(exactPart);
    case "vec3": return z.array(z.number().finite()).length(3).parse(value).map(exactPart);
    case "color": return z.array(z.number().finite()).length(4).parse(value).map(exactPart);
    default: return value;
  }
}

export function keySelectionParams(property: PropertyValue, context: PropertyContext, time: number) {
  // Keys returned by layer.tree use layer time, including negative stretch.
  return { comp: context.comp, keys: [{ layer: context.layer, prop: property.path, time }], timeBase: "layer" };
}

export function isKeyAtPlayhead(property: PropertyValue, context: PropertyContext): boolean {
  return property.keys.some((key) => Math.abs(keyCompTime(key.time, context) - context.time) < 0.25 / context.frameRate);
}

export function keyEditBatch(property: PropertyValue, context: PropertyContext, time: number, command: string, params: Record<string, unknown> = {}) {
  return { label: command === "keys.delete" ? "Delete Keyframe" : "Keyframe Interpolation", steps: [
    { command: "keys.select", params: keySelectionParams(property, context, time) },
    { command, params },
  ] };
}


export function isKeySelected(property: PropertyValue, context: PropertyContext, time: number) {
  return context.selectedKeys?.some((key) => key.layer === context.layer && key.prop === property.uid && key.time === time) ?? false;
}

export function keyClickParams(property: PropertyValue, context: PropertyContext, time: number, toggle = false) {
  return { ...keySelectionParams(property, context, time), selectProperties: true, ...(toggle ? { toggle: true } : {}) };
}

export function keySelectionBatch(property: PropertyValue, context: PropertyContext, time: number, toggle = false) {
  return { label: "Select Keyframe", steps: [
    { command: "keys.select", params: keyClickParams(property, context, time, toggle) },
    { command: "time.set", params: { comp: context.comp, time: keyCompTime(time, context) } },
  ] };
}
