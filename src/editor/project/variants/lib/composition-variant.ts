import { z } from "zod";
import type { VariantTree } from "../types/composition-variant";

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const variantTreeSchema = z.object({
  root: id, revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  nodes: z.array(z.object({ id, name: z.string(), children: z.array(id).max(128) }).strict()).min(1).max(128),
}).strict().superRefine((tree, context) => {
  const nodes = new Map(tree.nodes.map(node => [node.id, node]));
  const seen = new Set<number>();
  const visiting = new Set<number>();
  function visit(id: number): boolean {
    if (visiting.has(id) || !nodes.has(id)) return false;
    if (seen.has(id)) return true;
    visiting.add(id);
    const valid = nodes.get(id)?.children.every(visit) ?? false;
    visiting.delete(id); seen.add(id);
    return valid;
  }
  if (nodes.size !== tree.nodes.length || !visit(tree.root) || seen.size !== nodes.size)
    context.addIssue({ code: "custom", message: "Ungültiger Unterkompositionsbaum." });
});

/** Keep only the explicit choices still reachable through chosen parents. */
export function connectedSubcomps(tree: VariantTree, selected: number[]): number[] {
  const chosen = new Set([tree.root, ...selected]);
  const seen = new Set<number>();
  const pending = [tree.root];
  while (pending.length) {
    const id = pending.pop();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    for (const child of tree.nodes.find(node => node.id === id)?.children ?? [])
      if (chosen.has(child)) pending.push(child);
  }
  return selected.filter(id => id !== tree.root && seen.has(id));
}
