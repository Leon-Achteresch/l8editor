import { z } from "zod";
import type { PropertyGroup, PropertyNode } from "../../../inspector/types/properties";
import { pointSchema } from "../../lib/scene";
import type { LayerMask } from "../types/mask";

const points = z.array(pointSchema);
const shapeSchema = z.object({ vertices: points, in_tangents: points, out_tangents: points, closed: z.boolean() }).passthrough();
const pathValueSchema = z.union([z.object({ t: z.literal("Path"), v: shapeSchema }).transform(({ v }) => v), shapeSchema]);

const child = (group: PropertyGroup, name: string) => group.children.find((node) => node.path === `${group.path}/${name}`);
const valueOf = (node: PropertyNode | undefined) => node && "value" in node ? node.value : undefined;

export function layerMasks(tree: PropertyGroup | null | undefined): LayerMask[] {
  const masks = tree?.children.find((node) => node.path === "masks");
  if (!masks || !("children" in masks)) return [];
  return masks.children.flatMap((mask) => {
    if (!("children" in mask)) return [];
    const shape = pathValueSchema.safeParse(valueOf(child(mask, "path")));
    const feather = pointSchema.safeParse(valueOf(child(mask, "feather")));
    if (!shape.success || !shape.data.vertices.length) return [];
    return [{ uid: mask.uid, name: mask.name, path: `${mask.path}/path`, shape: shape.data, featherPath: `${mask.path}/feather`, feather: feather.success ? feather.data : [0, 0] }];
  });
}
