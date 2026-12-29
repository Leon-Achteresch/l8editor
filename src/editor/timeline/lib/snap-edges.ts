const SNAP_PIXELS = 8;

export function snapTolerance(width: number, duration: number) {
  return width > 0 && duration > 0 ? SNAP_PIXELS / width * duration : 0;
}

export function snapOffset(edges: readonly number[], targets: readonly number[], tolerance: number) {
  let nearest: number | null = null;
  for (const edge of edges) for (const target of targets) {
    const offset = target - edge;
    if (Math.abs(offset) <= tolerance && (nearest === null || Math.abs(offset) < Math.abs(nearest))) nearest = offset;
  }
  return nearest;
}
