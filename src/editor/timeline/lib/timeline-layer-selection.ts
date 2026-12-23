import type { TimelineLayer } from "../types/row";

export function timelineLayerSelection(
  visible: readonly TimelineLayer[],
  target: number,
  selected: readonly number[],
  { shiftKey, metaKey, ctrlKey }: Pick<MouseEvent, "shiftKey" | "metaKey" | "ctrlKey">,
  groups: readonly number[][] = [],
) {
  if (shiftKey) {
    const anchor = visible.findIndex(layer => layer.id === selected[0]);
    const end = visible.findIndex(layer => layer.id === target);
    if (anchor < 0 || end < 0) return [target];
    const range = visible.slice(Math.min(anchor, end), Math.max(anchor, end) + 1).map(layer => layer.id);
    // Keep the anchor first so successive Shift-clicks extend from the same layer.
    return anchor > end ? range.reverse() : range;
  }
  if (metaKey || ctrlKey) {
    const mates = groups.find(group => group.includes(target)) ?? [target];
    return selected.includes(target) ? selected.filter(id => !mates.includes(id)) : [...selected, target];
  }
  return [target];
}
