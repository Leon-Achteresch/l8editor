import type { PropertyGroup, PropertyNode } from "../types/properties";

export const REVEALED_GROUP = "property-group-revealed";
const ADDED_GROUPS = ["effects", "text", "masks"];

const childrenOf = (node: PropertyNode) => "children" in node ? node.children : [];

export function highestUid(node: PropertyNode): number {
  return Math.max(node.uid, ...childrenOf(node).map(highestUid));
}

export function containsUid(node: PropertyNode, uid: number): boolean {
  return node.uid === uid || childrenOf(node).some((child) => containsUid(child, uid));
}

function groupsIn(node: PropertyNode): PropertyGroup[] {
  return childrenOf(node).flatMap((child) => "children" in child ? child.path.endsWith("animators") ? groupsIn(child) : [child] : []);
}

export function groupAddedAfter(tree: PropertyGroup, uid: number): number | null {
  for (const path of ADDED_GROUPS) {
    const collection = tree.children.find((node) => node.path === path);
    const added = collection ? groupsIn(collection).filter((group) => group.uid > uid) : [];
    if (added.length) return Math.max(...added.map((group) => group.uid));
  }
  return tree.children.find((node) => node.path === "transform")?.uid ?? null;
}
