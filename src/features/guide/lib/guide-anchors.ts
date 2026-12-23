import { z } from "zod";
import type { GuideAnchor, GuideAnchorInfo, GuideProperty } from "../types/guide";
import anchors from "./guide-anchors.json";

const PROPERTIES: ReadonlyMap<string, GuideProperty> = new Map([
  ["text/sourceText", "text"], ["transform/position", "position"], ["transform/scale", "scale"],
  ["transform/rotation", "rotation"], ["transform/opacity", "opacity"],
]);
const GROUPS: ReadonlyMap<string, GuideAnchor> = new Map([["transform", "inspector.transform"], ["text", "inspector.text"]]);

export function isGuideAnchor(value: unknown): value is GuideAnchor {
  return typeof value === "string" && Object.hasOwn(anchors, value);
}

export const guideAnchorSchema = z.custom<GuideAnchor>(isGuideAnchor);

const infoSchema: z.ZodType<GuideAnchorInfo> = z.object({
  label: z.string(),
  via: z.array(guideAnchorSchema),
  scope: z.literal("layer").optional(),
  gesture: z.literal("time").optional(),
  property: z.enum(["text", "position", "scale", "rotation", "opacity"]).optional(),
  confirm: guideAnchorSchema.optional(),
  opens: guideAnchorSchema.optional(),
  needs: guideAnchorSchema.optional(),
  missing: z.string().optional(),
}).strict();

const INFOS = new Map(Object.entries(anchors).map(([id, info]) => [id, infoSchema.parse(info)]));

export const GUIDE_ANCHOR_IDS = Object.keys(anchors).filter(isGuideAnchor);

export function anchorInfo(anchor: GuideAnchor): GuideAnchorInfo {
  const info = INFOS.get(anchor);
  if (!info) throw new Error(`Unbekannter Anker ${anchor}`);
  return info;
}

export function guideAnchor(anchor: GuideAnchor | undefined, value?: string | number) {
  return { "data-guide": anchor, "data-guide-value": value };
}

export function propertyPath(property: GuideProperty) {
  return [...PROPERTIES].find(([, name]) => name === property)?.[0] ?? "";
}

export function propertyAnchor(path: string, part: "value" | "key" | "apply") {
  const property = PROPERTIES.get(path);
  if (!property) return guideAnchor(undefined);
  const anchor = part === "value" ? `property.${property}` : `property.${property}.${part}`;
  return guideAnchor(isGuideAnchor(anchor) ? anchor : undefined);
}

export function groupAnchor(path: string) {
  return GROUPS.get(path);
}
