import type { CurrentAddon, SnapshotComp } from "../types/current-addon";

export function currentAddon(comp: SnapshotComp | null, layer: SnapshotComp["layers"][number] | undefined): CurrentAddon | null {
  if (!comp) return null;
  if (layer?.addon) return { addon: layer.addon, target: { id: layer.addon.id, comp: comp.id, layer: layer.id } };
  return comp.addon ? { addon: comp.addon, target: { id: comp.addon.id, comp: comp.id } } : null;
}
