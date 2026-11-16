import type { PropertyGroup, PropertyNode, PropertyValue } from "../types/properties";

export function filterProperties(tree: PropertyGroup | null, filter: string): PropertyGroup | null {
  if (!tree || !filter) return tree;
  const matches = (property: PropertyValue) => filter.startsWith("path:") ? property.path === filter.slice(5) : filter === "animated" ? property.keys.length > 0 : filter === "effects" ? property.path.startsWith("effects/") : property.path.startsWith("transform/") && property.path.toLowerCase().includes(filter);
  const children = tree.children.flatMap<PropertyNode>((node) => {
    if (!("children" in node)) return matches(node) ? [node] : [];
    const group = filterProperties(node, filter);
    return group?.children.length ? [group] : [];
  });
  return { ...tree, children };
}
