import { toast } from "@/lib/toast";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import type { Snapshot } from "../../../types/editor";
import { layerMasks } from "./layer-masks";

export function maskTakesDelete({ comp, project, layer: tree }: Snapshot) {
  const { layer, selection, erase } = useMaskEditingStore.getState();
  const [selected, ...others] = project.selectedLayers;
  if (!comp || !selected || others.length || project.selectedKeys?.length || layer !== maskEditingKey(comp.id, selected)) return false;
  if (!layerMasks(tree?.properties).length) return false;
  if (selection.points.length) erase?.();
  else toast.info("Zuerst das Formen der Maske mit „Fertig“ beenden, dann löscht Entf die Ebene.");
  return true;
}
