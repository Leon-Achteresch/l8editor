import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useFontBatchBasket } from "./hooks/use-font-batch-basket";
import { FontBatchDialog } from "./FontBatchDialog";
import type { TextFontFamilyProps } from "../types/font-family";

export function FontFamilyBatch({ property, context, dirty }: TextFontFamilyProps) {
  const basket = useFontBatchBasket();
  const scope = `${context.projectGeneration}:${context.revision}:${context.comp}:${context.layer}:${property.uid}:${dirty}:${context.locked ?? false}`;
  const [openScope, setOpenScope] = useState<string | null>(null);
  const entry = { comp: context.comp, layer: context.layer, prop: property.uid, name: context.layerName ?? "Textebene" };
  const selected = basket.entries.some(t => t.comp === entry.comp && t.layer === entry.layer);
  const disabled = context.busy || dirty || context.locked || context.projectGeneration === undefined || context.revision === undefined;
  return <div className="font-batch-controls">
    <Button size="sm" variant="ghost" disabled={disabled || (!selected && basket.entries.length >= 32)} onClick={() => basket.toggle(entry)}>{selected ? "Aus Sammelauswahl entfernen" : "Für Sammelwechsel merken"}</Button>
    <Button size="sm" variant="outline" disabled={disabled || !basket.entries.length} onClick={() => setOpenScope(scope)}>Sammelwechsel ({basket.entries.length}) …</Button>
    {openScope === scope && <FontBatchDialog entries={basket.entries} context={context} remove={basket.remove} onClose={() => setOpenScope(null)} />}
  </div>;
}
