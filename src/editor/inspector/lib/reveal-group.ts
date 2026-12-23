import type { PropertyGroup, PropertyNode } from "../types/properties";

export const REVEALED_GROUP = "property-group-revealed";

const childrenOf = (node: PropertyNode) => "children" in node ? node.children : [];
const groupsOf = (node: PropertyNode) => childrenOf(node).filter((child): child is PropertyGroup => "children" in child);
const groupAt = (tree: PropertyGroup, path: string) => groupsOf(tree).find((group) => group.path === path);

export function highestUid(node: PropertyNode): number {
  return Math.max(node.uid, ...childrenOf(node).map(highestUid));
}

export function containsUid(node: PropertyNode, uid: number): boolean {
  return node.uid === uid || childrenOf(node).some((child) => containsUid(child, uid));
}

function outermostAdded(node: PropertyNode, uid: number): PropertyGroup[] {
  return groupsOf(node).flatMap((group) => group.uid > uid ? [group] : outermostAdded(group, uid));
}

export function groupAddedAfter(tree: PropertyGroup, uid: number): number | null {
  const effects = groupAt(tree, "effects");
  const added = tree.uid > uid ? effects ? groupsOf(effects) : [] : outermostAdded(tree, uid);
  if (added.length) return Math.max(...added.map((group) => group.uid));
  return groupAt(tree, "transform")?.uid ?? null;
}
