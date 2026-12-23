import { layerPropertiesSchema } from "../../inspector/lib/properties";
import { highestUid } from "../../inspector/lib/reveal-group";
import { engineCall } from "../../lib/engine";

export async function highestLayerUid(comp: number, layer: number): Promise<number> {
  try { return highestUid(layerPropertiesSchema.parse(await engineCall("layer.tree", { comp, layer })).properties); }
  catch (cause) {
    console.error("Der Stand der Zielebene ist nicht lesbar.", cause);
    return Infinity;
  }
}
