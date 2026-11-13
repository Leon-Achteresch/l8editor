import type { PropertyGroup } from "../../inspector/types/properties";

export function hasTransformAnimation(tree: PropertyGroup): boolean {
  return tree.children.some((node) => "children" in node ? hasTransformAnimation(node) : node.path.startsWith("transform/") && (node.keys.length > 0 || Boolean(node.expression)));
}
